from datetime import datetime, timezone
from unittest.mock import patch

import pytest

from trips.exceptions import BadRequest, QuotaExceeded
from trips.services import outside, tomtom, weather
from trips.services.weather import Series

from .test_plans import CHICAGO, DENVER, make_route, outside_world, three_routes  # noqa: F401 (fixture)

LEVELS = ["low", "moderate", "high", "severe", "no_travel"]
BODY = {"origin": {"lat": DENVER[0], "lon": DENVER[1]},
        "destination": {"lat": CHICAGO[0], "lon": CHICAGO[1]},
        "depart_at": "2026-11-28T08:00", "load_lb": 38000}


def fake_series(gusty=lambda lat, lon: False):
    """A stand-in for weather.get_series: calm everywhere, gusts of 60 where `gusty` says so."""
    def get_series(positions, start, end):
        n = int((end - start).total_seconds() // 3600) + 1
        return [Series(start, [5.0] * n, [60.0 if gusty(*p) else 10.0] * n, [0.0] * n, [0.0] * n)
                for p in positions]
    return get_series


def forecast_answer(url, params, *, service):
    """A stand-in for outside.get_json answering Open-Meteo forecasts."""
    start = datetime.strptime(params["start_hour"], "%Y-%m-%dT%H:%M").replace(tzinfo=timezone.utc)
    end = datetime.strptime(params["end_hour"], "%Y-%m-%dT%H:%M").replace(tzinfo=timezone.utc)
    n = int((end - start).total_seconds() // 3600) + 1
    hourly = {"time": [int(start.timestamp()) + 3600 * i for i in range(n)],
              "wind_speed_10m": [5.0] * n, "wind_gusts_10m": [10.0] * n,
              "rain": [0.0] * n, "showers": [0.0] * n, "snowfall": [0.0] * n}
    return [{"hourly": hourly} for _ in params["latitude"].split(",")]


@pytest.fixture
def fetch(outside_world):
    """The faked tomtom.fetch_routes, with the time zone and the clock faked too."""
    return outside_world


def post_plan(client, **over):
    return client.post("/api/plans", {**BODY, **over}, content_type="application/json")


def risk(client, plan_id, interval=25):
    return client.get(f"/api/plans/{plan_id}/risk", {"interval_miles": interval})


def create(client):
    r = post_plan(client)
    assert r.status_code == 200, r.json()
    return r.json()


def test_post_plan(client, fetch):
    data = create(client)
    assert set(data) == {"plan_id", "depart_at", "origin_time_zone", "allowed_intervals", "note", "routes",
                         "tomtom_credit", "empty_truck_lb", "truck_weight_lb", "truck_weight_capped"}
    assert data["depart_at"] == "2026-11-28T08:00:00-07:00"
    assert data["origin_time_zone"] == "America/Denver"
    assert data["allowed_intervals"] == [10, 25, 50]
    assert data["tomtom_credit"] == "Caption"
    assert data["note"] is None
    assert [r["id"] for r in data["routes"]] == ["A", "B", "C"]
    for route in data["routes"]:
        assert set(route) == {"id", "distance_miles", "duration_seconds", "arrive_at",
                              "geometry", "geometry_miles"}
        assert len(route["geometry"]) == len(route["geometry_miles"])
    assert data["routes"][0]["arrive_at"] == "2026-11-28T10:00:00-07:00"


def test_truck_weight_in_the_answer(client, fetch):
    data = create(client)
    assert data["empty_truck_lb"] == 35000 and data["truck_weight_lb"] == 73000
    assert post_plan(client, truck_lb=30000).json()["truck_weight_lb"] == 68000


@pytest.mark.parametrize("truck", [-1, 80001, None, "abc"])
def test_truck_weight_out_of_range(client, fetch, truck):
    r = post_plan(client, truck_lb=truck)
    assert r.status_code == 400 and r.json() == {"error": "Empty truck weight must be between 0 and 80,000 lb."}


def test_risk_ignores_the_truck_weight(client, fetch):
    with patch.object(weather, "get_series", fake_series(lambda lat, lon: lat > 40.5)):
        a = risk(client, post_plan(client, truck_lb=20000).json()["plan_id"]).json()
        b = risk(client, post_plan(client, truck_lb=40000).json()["plan_id"]).json()
    assert a == b


@pytest.mark.parametrize("load", [-1, 80001])
def test_load_out_of_range(client, fetch, load):
    r = post_plan(client, load_lb=load)
    assert r.status_code == 400 and r.json() == {"error": "Load must be between 0 and 80,000 lb."}


def test_unreadable_departure(client, fetch):
    r = post_plan(client, depart_at="tomorrow")
    assert r.status_code == 400 and set(r.json()) == {"error"} and r.json()["error"].endswith(".")


def test_note_for_one_route(client, fetch):
    fetch.return_value = three_routes()[:1]
    assert create(client)["note"] == "Only 1 truck route was found for this trip."


def test_note_for_two_routes(client, fetch):
    fetch.return_value = three_routes()[:2]
    assert create(client)["note"] == "Only 2 different truck routes were found for this trip."


def test_no_route(client, fetch):
    fetch.side_effect = BadRequest("No truck route was found between these two places.")
    r = post_plan(client)
    assert r.status_code == 400 and r.json() == {"error": "No truck route was found between these two places."}


def test_calm_weather_everything_low(client, fetch):
    plan = create(client)
    with patch.object(weather, "get_series", side_effect=fake_series()):
        r = risk(client, plan["plan_id"])
    assert r.status_code == 200
    data = r.json()
    assert data["travel_advised"] is True
    assert data["rankings"]["strict"]["order"] == ["A", "B", "C"]  # all equally calm, so fastest first
    assert data["rankings"]["relaxed"] == data["rankings"]["strict"]  # nothing is close-but-different to relax
    assert set(data["rankings"]["strict"]) == {"order", "why"}
    distance = {route["id"]: route["distance_miles"] for route in plan["routes"]}
    for route in data["routes"]:
        assert route["checkpoints"] and route["stretches"]
        assert {c["level"] for c in route["checkpoints"]} == {"low"}
        assert {s["level"] for s in route["stretches"]} == {"low"}
        assert list(route["miles_by_level"]) == LEVELS
        assert sum(route["miles_by_level"].values()) == pytest.approx(distance[route["id"]], abs=0.3)
        assert route["average_risk"] == 0


def test_gusty_route_ranks_last(client, fetch):
    plan = create(client)
    with patch.object(weather, "get_series", side_effect=fake_series(lambda lat, lon: lat < 39.5)):
        data = risk(client, plan["plan_id"]).json()
    a = next(route for route in data["routes"] if route["id"] == "A")
    assert {c["level"] for c in a["checkpoints"]} == {"no_travel"}
    for mode in ("strict", "relaxed"):  # No Travel miles decide in both
        assert data["rankings"][mode]["order"] == ["B", "C", "A"]
    assert data["travel_advised"] is True


def test_gusts_everywhere_travel_not_advised(client, fetch):
    plan = create(client)
    with patch.object(weather, "get_series", side_effect=fake_series(lambda lat, lon: True)):
        data = risk(client, plan["plan_id"]).json()
    assert data["travel_advised"] is False


def test_one_route_why(client, fetch):
    fetch.return_value = three_routes()[:1]
    plan = create(client)
    with patch.object(weather, "get_series", side_effect=fake_series()):
        data = risk(client, plan["plan_id"]).json()
    assert data["rankings"]["strict"] == {"order": ["A"], "why": "Only one route was found."}
    assert data["rankings"]["relaxed"] == data["rankings"]["strict"]


def test_spacing_must_be_one_of_three(client, fetch):
    plan = create(client)
    r = risk(client, plan["plan_id"], 20)
    assert r.status_code == 400 and r.json() == {"error": "Checkpoint spacing must be 10, 25 or 50 miles."}


def test_spacing_over_the_checkpoint_limit(client, fetch, settings):
    plan = create(client)
    settings.MAX_CHECKPOINTS = 12
    r = risk(client, plan["plan_id"], 10)
    assert r.status_code == 400 and r.json() == {"error": (
        "10-mile spacing needs more weather lookups than the free weather service allows "
        "for a trip this long. Choose 50 miles.")}


def test_unknown_plan(client):
    r = risk(client, "nope")
    assert r.status_code == 404 and r.json() == {"error": "This plan has expired. Please search again."}


def test_weather_quota_used_up(client, fetch):
    plan = create(client)
    busy = QuotaExceeded("The free weather service this app uses (Open-Meteo) has reached its limit for this minute. Please try again in a minute.")
    with patch.object(weather, "get_series", side_effect=busy):
        r = risk(client, plan["plan_id"])
    assert r.status_code == 503 and r.json() == {"error": "The free weather service this app uses (Open-Meteo) has reached its limit for this minute. Please try again in a minute."}


def test_weather_is_fetched_once_for_25_then_50(client, fetch):
    plan = create(client)
    with patch.object(outside, "get_json", side_effect=forecast_answer) as get_json:
        assert risk(client, plan["plan_id"], 25).status_code == 200
        assert risk(client, plan["plan_id"], 50).status_code == 200
    assert get_json.call_count == 1


def test_a_shared_checkpoint_is_requested_once(client, fetch):
    fetch.return_value = [make_route("A", 40.0, 2.0), make_route("B", 40.0, 2.5, miles=130.0)]
    plan = create(client)
    with patch.object(outside, "get_json", side_effect=forecast_answer) as get_json:
        assert risk(client, plan["plan_id"], 50).status_code == 200
    params = get_json.call_args.args[1]
    positions = list(zip(params["latitude"].split(","), params["longitude"].split(",")))
    assert len(positions) == len(set(positions))
    assert positions.count(("40.0", "-104.0")) == 1


def test_places_needs_three_letters(client):
    r = client.get("/api/places", {"q": "de"})
    assert r.status_code == 400 and r.json() == {"error": "Type at least 3 letters."}


def test_places_refuses_a_very_long_query(client):
    r = client.get("/api/places", {"q": "d" * 101})
    assert r.status_code == 400 and r.json() == {"error": "Type at most 100 letters."}


def test_places_returns_the_suggestions(client):
    found = [{"label": "Denver, CO", "lat": 39.74, "lon": -104.99}]
    with patch.object(tomtom, "suggest_places", return_value=found) as suggest:
        r = client.get("/api/places", {"q": "denv"})
    assert r.status_code == 200 and r.json() == found
    suggest.assert_called_once_with("denv")
