"""Create a plan (routes for one trip), keep it for an hour, and look it up again."""
import secrets
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from django.conf import settings
from django.core.cache import cache

from ..exceptions import BadRequest, PlanNotFound
from . import tomtom, weather
from .checkpoints import after, count_checkpoints
from .geo import haversine_miles, thin
from .types import Plan

KG_PER_LB = 0.45359237
MAX_TRIP_HOURS = 72
INTERVALS = [10, 25, 50]
NO_ROUTE = "No truck route was found between these two places."


def now() -> datetime:
    return datetime.now(timezone.utc)


def _depart_at(depart_at_local: str, time_zone: str) -> datetime:
    """Clock time at the origin, checked against the allowed window."""
    zone = ZoneInfo(time_zone)
    depart_at = datetime.strptime(depart_at_local, "%Y-%m-%dT%H:%M").replace(tzinfo=zone)
    here = now().astimezone(zone)
    # compared with the UTC now(), so a clock change can't shift the limits by an hour
    if depart_at < now() - timedelta(hours=1):
        raise BadRequest("That departure time has already passed at the origin "
                         f"(it is {here:%b} {here.day}, {here.hour % 12 or 12}:{here:%M %p} there).")
    if depart_at > now() + timedelta(days=settings.MAX_DEPART_AHEAD_DAYS):
        raise BadRequest(f"Departure can be at most {settings.MAX_DEPART_AHEAD_DAYS} days ahead, "
                         "because the weather forecast ends after 16 days.")
    return depart_at


def create_plan(origin: tuple[float, float], destination: tuple[float, float],
                depart_at_local: str, load_lb: int, truck_lb: int | None = None) -> Plan:
    if haversine_miles(origin, destination) < 1:
        raise BadRequest("Origin and destination are the same place.")
    time_zone = weather.lookup_time_zone(*origin)
    depart_at = _depart_at(depart_at_local, time_zone)
    if truck_lb is None:
        truck_lb = settings.EMPTY_TRUCK_LB
    gross_lb = min(load_lb + truck_lb, settings.MAX_GROSS_LB)
    # TomTom wants a departure in the future; the plan, ETAs and weather keep the typed time
    tomtom_depart_at = max(depart_at, now() + timedelta(minutes=1))
    routes = tomtom.fetch_routes(origin, destination, tomtom_depart_at, gross_weight_kg=round(gross_lb * KG_PER_LB))
    routes = [r for r in routes if len(r.points) >= 2]
    if not routes:
        raise BadRequest(NO_ROUTE)
    if any(r.duration_seconds > MAX_TRIP_HOURS * 3600 for r in routes):
        raise BadRequest("This trip is too long to forecast.")
    plan = Plan(secrets.token_urlsafe(8), depart_at, time_zone, load_lb, routes, truck_lb, gross_lb)
    cache.set(f"plan:{plan.id}", plan, settings.PLAN_TTL_SECONDS)
    return plan


def get_plan(plan_id: str) -> Plan:
    plan = cache.get(f"plan:{plan_id}")
    if plan is None:
        raise PlanNotFound("This plan has expired. Please search again.")
    return plan


def allowed_intervals(plan: Plan) -> list[int]:
    """The spacings whose checkpoints, over all routes, fit the weather service's allowance."""
    return [i for i in INTERVALS
            if sum(count_checkpoints(r.distance_miles, i) for r in plan.routes) <= settings.MAX_CHECKPOINTS]


def _note(count: int) -> str | None:
    if count == 1:
        return "Only 1 truck route was found for this trip."
    if count == 2:
        return "Only 2 different truck routes were found for this trip."
    return None


def describe(plan: Plan) -> dict:
    """The POST /api/plans answer (design doc 7.2)."""
    routes = []
    for r in plan.routes:
        geometry, geometry_miles = thin(r.points, r.cum_miles)
        arrive_at = after(plan.depart_at, r.duration_seconds)
        routes.append({"id": r.id, "distance_miles": round(r.distance_miles, 1),
                       "duration_seconds": round(r.duration_seconds),
                       "arrive_at": arrive_at.isoformat(timespec="seconds"),
                       "geometry": geometry, "geometry_miles": geometry_miles})
    return {"plan_id": plan.id, "depart_at": plan.depart_at.isoformat(timespec="seconds"),
            "origin_time_zone": plan.time_zone, "allowed_intervals": allowed_intervals(plan),
            "note": _note(len(plan.routes)), "routes": routes,
            "tomtom_credit": tomtom.copyright_caption(),
            "empty_truck_lb": plan.truck_lb, "truck_weight_lb": plan.gross_lb,
            "truck_weight_capped": plan.load_lb + plan.truck_lb > settings.MAX_GROSS_LB}
