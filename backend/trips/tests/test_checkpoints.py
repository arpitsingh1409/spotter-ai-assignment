from datetime import datetime, timedelta, timezone
import pytest
from trips.services.types import Route
from trips.services.checkpoints import place_checkpoints, count_checkpoints
from trips.services.geo import haversine_miles

T0 = datetime(2026, 11, 28, 15, 0, tzinfo=timezone.utc)
ROUTE = Route("A", [(0, 0), (0, 1), (0, 2)], [0, 60, 120], [0, 3600, 9000])   # second half is slower

def test_start_every_interval_and_end():
    cps = place_checkpoints(ROUTE, 50, T0)
    assert [c.mile for c in cps] == [0, 50, 100, 120]
    assert [(c.eta - T0).total_seconds() for c in cps] == pytest.approx([0, 3000, 7200, 9000])
    assert cps[1].lat == 0 and cps[1].lon == pytest.approx(50 / 60)

def test_exact_multiple_has_no_extra_end():
    r = Route("A", [(0, 0), (0, 1), (0, 2)], [0, 50, 100], [0, 3000, 6000])
    assert [c.mile for c in place_checkpoints(r, 50, T0)] == [0, 50, 100]

def test_route_shorter_than_one_interval():
    r = Route("A", [(0, 0), (0, 0.1)], [0, 7], [0, 600])
    assert [c.mile for c in place_checkpoints(r, 10, T0)] == [0, 7]

@pytest.mark.parametrize("miles,interval,n", [(120, 50, 4), (100, 50, 3), (7, 10, 2), (1004.2, 25, 42)])
def test_count_matches_placement_rule(miles, interval, n):
    assert count_checkpoints(miles, interval) == n

def test_haversine_one_degree_of_longitude_at_equator():
    assert haversine_miles((0, 0), (0, 1)) == pytest.approx(69.09, abs=0.05)   # Earth radius 3958.8 miles

def test_eta_is_real_elapsed_time_across_a_clock_change():
    from zoneinfo import ZoneInfo
    depart = datetime(2027, 3, 13, 20, 0, tzinfo=ZoneInfo("America/Denver"))  # clocks go forward at 2:00
    r = Route("A", [(0, 0), (0, 1)], [0, 60], [0, 36000])
    last = place_checkpoints(r, 50, depart)[-1]
    utc = lambda t: t.astimezone(timezone.utc)
    assert (utc(last.eta) - utc(depart)).total_seconds() == 36000
    assert last.eta.isoformat() == "2027-03-14T07:00:00-06:00"
