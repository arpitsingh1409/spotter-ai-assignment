from datetime import datetime, timedelta, timezone
from unittest.mock import patch

import pytest

from trips.exceptions import BadRequest, PlanNotFound
from trips.services import geo, plans, tomtom, weather
from trips.services.types import Route

DENVER, CHICAGO = (39.7392, -104.9903), (41.8781, -87.6298)
NOW = datetime(2026, 11, 28, 12, tzinfo=timezone.utc)  # 5:00 AM in Denver


def make_route(route_id, lat, hours, start_lon=-104.0, miles=120.0, steps=10):
    """A straight line east along one latitude, about `miles` long, driven in `hours`."""
    span = miles / (69.172 * 0.766)  # degrees of longitude near 40 N
    points = [(lat, start_lon + span * i / steps) for i in range(steps + 1)]
    cum = [0.0]
    for a, b in zip(points, points[1:]):
        cum.append(cum[-1] + geo.haversine_miles(a, b))
    return Route(route_id, points, cum, [hours * 3600 * m / cum[-1] for m in cum])


def three_routes():
    return [make_route("A", 39.0, 2.0), make_route("B", 40.0, 2.5), make_route("C", 41.0, 3.0)]


@pytest.fixture
def outside_world():
    """TomTom, the time-zone lookup and the clock, all faked."""
    with patch.object(tomtom, "fetch_routes", return_value=three_routes()) as fetch, \
         patch.object(tomtom, "copyright_caption", return_value="Caption"), \
         patch.object(weather, "lookup_time_zone", return_value="America/Denver"), \
         patch.object(plans, "now", return_value=NOW):
        yield fetch


def test_create_plan_reads_the_time_at_the_origin_and_keeps_the_plan(outside_world):
    plan = plans.create_plan(DENVER, CHICAGO, "2026-11-28T08:00", 38000)
    assert plan.depart_at.isoformat() == "2026-11-28T08:00:00-07:00"
    assert plan.time_zone == "America/Denver"
    assert outside_world.call_args.kwargs["gross_weight_kg"] == round((38000 + 35000) * 0.45359237)
    assert plans.get_plan(plan.id) == plan


def test_gross_weight_is_capped_at_the_legal_limit(outside_world):
    plans.create_plan(DENVER, CHICAGO, "2026-11-28T08:00", 60000)
    assert outside_world.call_args.kwargs["gross_weight_kg"] == round(80000 * 0.45359237)


def test_truck_weight_defaults_to_the_setting_and_gross_is_told_to_tomtom(outside_world):
    plan = plans.create_plan(DENVER, CHICAGO, "2026-11-28T08:00", 38000)
    assert (plan.truck_lb, plan.gross_lb) == (35000, 73000)
    assert outside_world.call_args.kwargs["gross_weight_kg"] == round(73000 * 0.45359237)
    answer = plans.describe(plan)
    assert (answer["empty_truck_lb"], answer["truck_weight_lb"], answer["truck_weight_capped"]) == (35000, 73000, False)


def test_a_given_truck_weight_replaces_the_default(outside_world):
    plan = plans.create_plan(DENVER, CHICAGO, "2026-11-28T08:00", 38000, truck_lb=30000)
    assert (plan.truck_lb, plan.gross_lb) == (30000, 68000)


def test_the_answer_says_when_the_truck_weight_was_capped(outside_world):
    plan = plans.create_plan(DENVER, CHICAGO, "2026-11-28T08:00", 60000, truck_lb=35000)
    assert plan.gross_lb == 80000
    answer = plans.describe(plan)
    assert (answer["truck_weight_lb"], answer["truck_weight_capped"]) == (80000, True)


def test_same_place_twice_is_refused(outside_world):
    with pytest.raises(BadRequest, match="^Origin and destination are the same place.$"):
        plans.create_plan(DENVER, DENVER, "2026-11-28T08:00", 38000)


def test_a_departure_two_hours_ago_is_refused(outside_world):
    with pytest.raises(BadRequest) as e:
        plans.create_plan(DENVER, CHICAGO, "2026-11-28T03:00", 38000)
    assert str(e.value.detail) == (
        "That departure time has already passed at the origin (it is Nov 28, 5:00 AM there).")


def test_a_departure_thirty_minutes_ago_is_accepted_and_tomtom_gets_a_future_time(outside_world):
    plan = plans.create_plan(DENVER, CHICAGO, "2026-11-28T04:30", 38000)
    assert plan.depart_at.isoformat() == "2026-11-28T04:30:00-07:00"  # the plan keeps the typed time
    assert outside_world.call_args.args[2] >= NOW + timedelta(minutes=1)


def test_a_departure_too_far_ahead_is_refused(outside_world):
    with pytest.raises(BadRequest) as e:
        plans.create_plan(DENVER, CHICAGO, "2026-12-12T08:00", 38000)
    assert str(e.value.detail) == (
        "Departure can be at most 13 days ahead, because the weather forecast ends after 16 days.")


def test_a_route_over_72_hours_is_refused(outside_world):
    outside_world.return_value = [make_route("A", 39.0, 73.0)]
    with pytest.raises(BadRequest, match="^This trip is too long to forecast.$"):
        plans.create_plan(DENVER, CHICAGO, "2026-11-28T08:00", 38000)


def test_routes_with_fewer_than_two_points_are_dropped(outside_world):
    outside_world.return_value = [Route("A", [DENVER], [0.0], [0.0])]
    with pytest.raises(BadRequest, match="^No truck route was found between these two places.$"):
        plans.create_plan(DENVER, CHICAGO, "2026-11-28T08:00", 38000)


def test_unknown_plan():
    with pytest.raises(PlanNotFound) as e:
        plans.get_plan("nope")
    assert str(e.value.detail) == "This plan has expired. Please search again."


def test_allowed_intervals_follow_the_checkpoint_limit(outside_world, settings):
    plan = plans.create_plan(DENVER, CHICAGO, "2026-11-28T08:00", 38000)
    settings.MAX_CHECKPOINTS = 12
    assert plans.allowed_intervals(plan) == [50]
    settings.MAX_CHECKPOINTS = 350
    assert plans.allowed_intervals(plan) == [10, 25, 50]


def test_thin_drops_close_points_keeps_the_ends_and_gives_lon_lat():
    points = [(40.0, -105.0), (40.0, -104.999), (40.0, -104.99), (40.0, -104.9), (40.0, -104.8999)]
    miles = [0.0, 0.05, 0.5, 5.0, 5.01]
    line, kept = geo.thin(points, miles)
    assert line == [[-105.0, 40.0], [-104.99, 40.0], [-104.9, 40.0], [-104.8999, 40.0]]
    assert kept == [0.0, 0.5, 5.0, 5.01]


def test_arrive_at_is_real_elapsed_time_across_a_clock_change(outside_world):
    outside_world.return_value = [make_route("A", 39.0, 10.0)]
    with patch.object(plans, "now", return_value=datetime(2027, 3, 14, 2, tzinfo=timezone.utc)):  # 7 PM in Denver
        plan = plans.create_plan(DENVER, CHICAGO, "2027-03-13T20:00", 38000)
    assert plans.describe(plan)["routes"][0]["arrive_at"] == "2027-03-14T07:00:00-06:00"
