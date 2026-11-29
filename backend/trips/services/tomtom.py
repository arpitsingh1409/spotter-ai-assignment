"""TomTom truck routes (with a detour fallback) and address suggestions."""
import hashlib
from datetime import datetime
from math import cos, radians
from urllib.parse import quote

from django.conf import settings
from django.core.cache import cache

from . import outside
from ..exceptions import BadRequest, QuotaExceeded, UpstreamError
from .checkpoints import positions
from .geo import haversine_miles
from .types import Route

ROUTING_URL = "https://api.tomtom.com/routing/1/calculateRoute/{}/json"
SEARCH_URL = "https://api.tomtom.com/search/2/search/{}.json"
CAPTION_URL = "https://api.tomtom.com/map/2/copyrights/caption.json"
METRES_PER_MILE = 1609.344
NO_ROUTE_CODES = {"NO_ROUTE_FOUND", "MAP_MATCHING_FAILURE"}
IDS = "ABC"
FALLBACK_CAPTION = "© TomTom"
SUGGESTIONS_SECONDS = 86400  # the owner's decision for a demo: remember each suggestion answer for a day
_caption = None  # remembered after the first success, once per server process


def _get(url, params):
    """Ask TomTom; turn its refusals into one plain sentence."""
    try:
        return outside.get_json(url, {**params, "key": settings.TOMTOM_API_KEY}, service="TomTom")
    except outside.Rejected as e:
        body = e.body if isinstance(e.body, dict) else {}
        code = (body.get("detailedError") or {}).get("code")
        if code in NO_ROUTE_CODES:
            raise BadRequest("No truck route was found between these two places.") from None
        raise UpstreamError("TomTom rejected the request.") from None


def _joined_points(legs):
    """Legs' points end to end without the repeated joint point, and where each raw index landed."""
    points, index = [], []
    for leg_no, leg in enumerate(legs):
        for j, p in enumerate(leg["points"]):
            if leg_no and j == 0:
                index.append(len(points) - 1)
                continue
            index.append(len(points))
            points.append((p["latitude"], p["longitude"]))
    return points, index


def parse_route(raw: dict, route_id: str) -> Route:
    points, index = _joined_points(raw["legs"])
    summary = raw["summary"]
    progress = raw.get("progress") or [
        {"pointIndex": 0, "distanceInMeters": 0, "travelTimeInSeconds": 0},
        {"pointIndex": len(index) - 1, "distanceInMeters": summary["lengthInMeters"],
         "travelTimeInSeconds": summary["travelTimeInSeconds"]},
    ]
    known = [(index[p["pointIndex"]], p["distanceInMeters"] / METRES_PER_MILE, p["travelTimeInSeconds"])
             for p in progress]
    cum_miles, cum_seconds = [0.0] * len(points), [0.0] * len(points)
    for (i, m0, s0), (j, m1, s1) in zip(known, known[1:]):
        steps = [haversine_miles(points[k - 1], points[k]) for k in range(i + 1, j + 1)]
        total, run = sum(steps), 0.0
        for k, step in zip(range(i + 1, j + 1), steps):
            run += step
            share = run / total if total else (k - i) / (j - i)
            cum_miles[k], cum_seconds[k] = m0 + share * (m1 - m0), s0 + share * (s1 - s0)
    return Route(route_id, points, cum_miles, cum_seconds)


def _samples(route: Route) -> list[tuple[float, float]]:
    return positions(route, 5)


def overlap_fraction(a: Route, b: Route) -> float:
    """Share of a's 5-mile samples that lie within 3 miles of one of b's."""
    sa, sb = _samples(a), _samples(b)
    near = sum(any(haversine_miles(p, q) <= 3 for q in sb) for p in sa)
    return near / len(sa)


def detour_points(origin, destination) -> list[tuple[float, float]]:
    """The midpoint pushed sideways by 15% of the line's length, once each way."""
    (lat0, lon0), (lat1, lon1) = origin, destination
    mid_lat, mid_lon = (lat0 + lat1) / 2, (lon0 + lon1) / 2
    shrink = cos(radians(mid_lat))  # a degree of longitude is shorter away from the equator
    d_lat, d_lon = 0.15 * (lon1 - lon0) * shrink, -0.15 * (lat1 - lat0) / shrink
    return [(mid_lat + d_lat, mid_lon + d_lon), (mid_lat - d_lat, mid_lon - d_lon)]


def _route_params(depart_at: datetime, gross_weight_kg: int, alternatives: int) -> dict:
    return {
        "travelMode": "truck", "vehicleWeight": gross_weight_kg, "vehicleCommercial": "true",
        "maxAlternatives": alternatives, "departAt": depart_at.isoformat(timespec="seconds"),
        "routeRepresentation": "polyline",
        "extendedRouteRepresentation": ["distance", "travelTime"],
    }


def _locations(*parts) -> str:
    return ":".join(parts)


def fetch_routes(origin: tuple[float, float], destination: tuple[float, float],
                 depart_at: datetime, gross_weight_kg: int) -> list[Route]:
    start, end = f"{origin[0]},{origin[1]}", f"{destination[0]},{destination[1]}"
    body = _get(ROUTING_URL.format(_locations(start, end)), _route_params(depart_at, gross_weight_kg, 2))
    routes = [parse_route(raw, IDS[i]) for i, raw in enumerate(body["routes"][:3])]
    for lat, lon in detour_points(origin, destination):
        if len(routes) == 3:
            break
        via = f"circle({lat},{lon},15000)"
        try:
            raw = _get(ROUTING_URL.format(_locations(start, via, end)),
                       _route_params(depart_at, gross_weight_kg, 0))["routes"][0]
        except (BadRequest, UpstreamError, QuotaExceeded):
            continue  # no road through this detour, or TomTom failed on it; we still have the routes in hand
        candidate = parse_route(raw, IDS[len(routes)])
        if all(overlap_fraction(candidate, kept) < 0.9 for kept in routes):
            routes.append(candidate)
    return routes


def suggest_places(query: str) -> list[dict]:
    """Up to 5 US places for a partly typed address; each answer is remembered for a day."""
    normalised = " ".join(query.lower().split())
    cache_key = "suggest:" + hashlib.sha256(normalised.encode()).hexdigest()
    found = cache.get(cache_key)
    if found is not None:
        return found
    params = {"typeahead": "true", "countrySet": "US", "limit": 5}
    body = _get(SEARCH_URL.format(quote(query, safe="")), params)
    places = [{"label": r["address"]["freeformAddress"],
               "lat": r["position"]["lat"], "lon": r["position"]["lon"]}
              for r in body.get("results", [])[:5]]
    cache.set(cache_key, places, SUGGESTIONS_SECONDS)
    return places


def copyright_caption() -> str:
    """TomTom's own copyright line, asked for once; never raises."""
    global _caption
    if _caption is None:
        try:
            _caption = (_get(CAPTION_URL, {}).get("copyrightsCaption") or "").strip() or None
        except Exception:  # any failure: show the fallback now and try again next time
            return FALLBACK_CAPTION
    return _caption or FALLBACK_CAPTION  # an empty caption is remembered as nothing, so it is asked for again
