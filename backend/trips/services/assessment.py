"""The GET /risk answer: weather and risk at every checkpoint, and the routes ranked (design doc 7.3)."""
from ..exceptions import BadRequest
from . import ranking, risk, weather
from .checkpoints import HOUR, after, hour_down, hour_up, place_checkpoints
from .plans import allowed_intervals
from .risk import Level
from .types import Plan


def _check_interval(plan: Plan, interval_miles: int) -> None:
    allowed = allowed_intervals(plan)
    if interval_miles not in allowed:
        choices = " or ".join(str(i) for i in allowed)
        raise BadRequest(f"{interval_miles}-mile spacing needs more weather lookups than the free weather "
                         f"service allows for a trip this long. Choose {choices} miles.")


def _readings(plan: Plan, checkpoints: list) -> list:
    """One weather lookup for every checkpoint of every route (get_series asks once per position)."""
    last_arrival = max(after(plan.depart_at, r.duration_seconds) for r in plan.routes)
    series = weather.get_series([(c.lat, c.lon) for c in checkpoints],
                                hour_down(plan.depart_at), hour_up(last_arrival) + HOUR)
    return [s.at(c.eta) for s, c in zip(series, checkpoints)]


def _checkpoint(c, reading, level, reason) -> dict:
    return {"mile": round(c.mile, 1), "lat": round(c.lat, 5), "lon": round(c.lon, 5),
            "eta": c.eta.isoformat(timespec="seconds"),
            "wind_mph": reading.wind_mph, "gust_mph": reading.gust_mph,
            "rain_in_hr": reading.rain_in_hr, "snow_in_hr": reading.snow_in_hr,
            "level": level.slug, "reason": reason}


def _route(route, checkpoints, readings, load_lb) -> tuple[dict, ranking.RouteScore]:
    assessed = [risk.assess(r, load_lb) for r in readings]
    levels = [level for level, _ in assessed]
    pieces = ranking.merge(ranking.stretches([c.mile for c in checkpoints], levels, route.distance_miles))
    miles = ranking.miles_by_level(pieces)
    score = ranking.RouteScore(route.id, miles, ranking.average_risk(miles), route.duration_seconds)
    body = {
        "id": route.id,
        "checkpoints": [_checkpoint(c, r, *a) for c, r, a in zip(checkpoints, readings, assessed)],
        "stretches": [{"from_mile": round(s.from_mile, 1), "to_mile": round(s.to_mile, 1),
                       "level": s.level.slug} for s in pieces],
        "miles_by_level": {level.slug: round(m, 1) for level, m in miles.items()},
        "average_risk": round(score.average_risk, 2),
    }
    return body, score


def assess_plan(plan: Plan, interval_miles: int) -> dict:
    _check_interval(plan, interval_miles)
    per_route = [place_checkpoints(r, interval_miles, plan.depart_at) for r in plan.routes]
    readings = _readings(plan, [c for cps in per_route for c in cps])  # all routes' checkpoints in one list
    results, start = [], 0
    for r, cps in zip(plan.routes, per_route):
        results.append(_route(r, cps, readings[start:start + len(cps)], plan.load_lb))  # this route's share
        start += len(cps)
    scores = [score for _, score in results]
    # Both rankings go out together, so switching between them in the browser asks for nothing.
    rankings = {mode: ranking.rank(scores, relaxed=relaxed) for mode, relaxed in (("strict", False), ("relaxed", True))}
    return {
        "routes": [body for body, _ in results],
        # the same in both rankings: neither ever puts a route with more No Travel miles first
        "travel_advised": rankings["strict"][0].miles[Level.NO_TRAVEL] == 0,
        "rankings": {mode: {"order": [s.route_id for s in ranked],
                            "why": ranking.explain(ranked, relaxed=mode == "relaxed")}
                     for mode, ranked in rankings.items()},
    }
