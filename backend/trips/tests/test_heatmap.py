from datetime import datetime, timedelta, timezone
from unittest.mock import patch
from zoneinfo import ZoneInfo

import pytest
from django.conf import settings

from trips.services import grid, weather
from trips.services.heatmap import heatmap_for_plan
from trips.services.types import Plan
from trips.services.weather import Series

from .test_api import create, fake_series
from .test_plans import outside_world, three_routes  # noqa: F401 (fixture)

DEPART = datetime(2026, 11, 28, 8, 30, tzinfo=ZoneInfo("America/Denver"))
START = datetime(2026, 11, 28, 15, tzinfo=timezone.utc)  # 8:00 in Denver


def make_plan(load_lb=38000):
    return Plan("p1", DEPART, "America/Denver", load_lb, three_routes())


def the_grid(plan):
    return grid.build_grid([r.points for r in plan.routes], half_width_miles=settings.CORRIDOR_HALF_WIDTH_MILES,
                           start_cell_miles=settings.GRID_START_CELL_MILES, max_cells=settings.MAX_GRID_CELLS)


def series(gusts=lambda square, hour: 10.0):
    """A stand-in for weather.get_series: 49 hours per position, gusts chosen per square and hour."""
    def get_series(positions, start, end):
        return [Series(start, [5.0] * 49, [gusts(i, h) for h in range(49)], [0.0] * 49, [0.0] * 49)
                for i in range(len(positions))]
    return get_series


def run(plan, get_series):
    with patch.object(weather, "get_series", side_effect=get_series) as mock:
        return heatmap_for_plan(plan), mock


def test_calm_weather():
    plan = make_plan()
    body, _ = run(plan, series())
    g = the_grid(plan)
    assert len(body["frames"]) == 49 and all(f == "0" * len(g.cells) for f in body["frames"])
    assert len(body["hours"]) == 49
    assert body["hours"][0] == "2026-11-28T08:00:00-07:00"
    assert body["hours"][48] == "2026-11-30T08:00:00-07:00"
    assert body["bounds"] == {"west": g.west, "south": g.south, "east": g.east, "north": g.north}
    assert (body["cols"], body["rows"], body["cells"]) == (g.cols, g.rows, g.cells)


def test_one_gusty_square_at_one_hour():
    body, _ = run(make_plan(), series(lambda square, hour: 60.0 if (square, hour) == (0, 5) else 10.0))
    assert body["frames"][5][0] == "4" and body["frames"][4][0] == "0"


@pytest.mark.parametrize("load_lb, digit", [(30001, "4"), (30000, "3")])
def test_the_load_rule_reaches_the_picture(load_lb, digit):
    body, _ = run(make_plan(load_lb), series(lambda square, hour: 47.0))
    assert set("".join(body["frames"])) == {digit}


def test_one_weather_request_for_the_centres_over_49_hours():
    plan = make_plan()
    _, mock = run(plan, series())
    mock.assert_called_once()
    positions, start, end = mock.call_args.args
    assert positions == the_grid(plan).centers
    assert start == START and end == START + timedelta(hours=48)


def test_heatmap_endpoint(client, outside_world):
    plan = create(client)
    with patch.object(weather, "get_series", side_effect=fake_series()):
        r = client.get(f"/api/plans/{plan['plan_id']}/heatmap")
    assert r.status_code == 200
    assert set(r.json()) == {"bounds", "cols", "rows", "cells", "hours", "frames"}


def test_heatmap_for_an_unknown_plan(client):
    r = client.get("/api/plans/nope/heatmap")
    assert r.status_code == 404 and r.json() == {"error": "This plan has expired. Please search again."}
