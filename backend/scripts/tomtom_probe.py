"""Probe TomTom once: route counts, progress density, detour forms, suggestions.

Run from backend/: .venv/bin/python scripts/tomtom_probe.py
Prints findings only, never the key or a full URL.
"""
import os
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from statistics import median

import requests

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
import django  # noqa: E402

django.setup()
from django.conf import settings  # noqa: E402

KEY = settings.TOMTOM_API_KEY
ROUTING = "https://api.tomtom.com/routing/1/calculateRoute/{}/json"
DENVER, CHICAGO = (39.7392, -104.9903), (41.8781, -87.6298)
LA, NEW_YORK = (34.0522, -118.2437), (40.7128, -74.0060)


def call(url, params):
    """One GET, at most ~3 per second. Returns (status, json-or-text, seconds)."""
    time.sleep(0.3)
    start = time.monotonic()
    try:
        resp = requests.get(url, params={**params, "key": KEY}, timeout=30)
    except requests.RequestException as e:
        sys.exit(f"Network error: {type(e).__name__}")  # the exception's text would include the URL with the key
    took = time.monotonic() - start
    try:
        body = resp.json()
    except ValueError:
        body = resp.text[:200]
    return resp.status_code, body, took


def route_params(alternatives):
    depart = (datetime.now(timezone.utc) + timedelta(hours=2)).isoformat(timespec="seconds")
    return {
        "travelMode": "truck", "vehicleWeight": 33000, "vehicleCommercial": "true",
        "maxAlternatives": alternatives, "departAt": depart,
        "routeRepresentation": "polyline",
        "extendedRouteRepresentation": ["distance", "travelTime"],
    }


def locations(*parts):
    return ":".join(parts)


def latlon(p):
    return f"{p[0]},{p[1]}"


def describe(label, status, body, took):
    print(f"\n== {label}: HTTP {status}, {took:.2f}s")
    if status != 200:
        print("   body:", body if isinstance(body, str) else {k: body[k] for k in list(body)[:3]})
        return
    routes = body.get("routes", [])
    print(f"   routes: {len(routes)}; route keys: {sorted(routes[0]) if routes else []}")
    for i, r in enumerate(routes):
        points = sum(len(leg["points"]) for leg in r["legs"])
        progress = r.get("progress", [])
        gaps = [(b["distanceInMeters"] - a["distanceInMeters"]) / 1609.344
                for a, b in zip(progress, progress[1:])]
        spacing = f"median {median(gaps):.2f} mi, max {max(gaps):.2f} mi" if gaps else "n/a"
        print(f"   route {i}: {r['summary']['lengthInMeters'] / 1609.344:.0f} mi, "
              f"{len(r['legs'])} legs, {points} points, {len(progress)} progress entries ({spacing})")
        if i == 0 and progress:
            print(f"   first progress entries: {progress[:2]}")


def main():
    if not KEY:
        sys.exit("TOMTOM_API_KEY is not set.")
    for label, a, b in [("Denver -> Chicago", DENVER, CHICAGO), ("LA -> New York", LA, NEW_YORK)]:
        describe(label, *call(ROUTING.format(locations(latlon(a), latlon(b))), route_params(2)))

    mid = ((DENVER[0] + CHICAGO[0]) / 2 + 1.5, (DENVER[1] + CHICAGO[1]) / 2)
    circle = f"circle({mid[0]},{mid[1]},15000)"
    describe("Detour via circle waypoint",
             *call(ROUTING.format(locations(latlon(DENVER), circle, latlon(CHICAGO))), route_params(0)))
    describe("Detour via plain waypoint",
             *call(ROUTING.format(locations(latlon(DENVER), latlon(mid), latlon(CHICAGO))), route_params(0)))

    search = {"typeahead": "true", "countrySet": "US", "limit": 5}
    for label, path in [("Geocoding", "geocode"), ("Fuzzy Search", "search")]:
        status, body, took = call(f"https://api.tomtom.com/search/2/{path}/denv.json", search)
        print(f"\n== {label} 'denv': HTTP {status}, {took:.2f}s")
        for r in (body.get("results", []) if status == 200 else []):
            print(f"   {r.get('type')}: {r['address'].get('freeformAddress')} @ {r['position']}")


if __name__ == "__main__":
    main()
