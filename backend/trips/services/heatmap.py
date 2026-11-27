"""The GET /heatmap answer: a risk digit for every corridor square for each of 49 hours (design doc 7.4)."""
from django.conf import settings

from . import risk, weather
from .assessment import _hour_down
from .checkpoints import after
from .grid import build_grid
from .types import Plan

HOURS = 49  # the departure hour and the 48 after it


def heatmap_for_plan(plan: Plan) -> dict:
    grid = build_grid([r.points for r in plan.routes], half_width_miles=settings.CORRIDOR_HALF_WIDTH_MILES,
                      start_cell_miles=settings.GRID_START_CELL_MILES, max_cells=settings.MAX_GRID_CELLS)
    first = _hour_down(plan.depart_at).astimezone(plan.depart_at.tzinfo)
    hours = [after(first, i * 3600) for i in range(HOURS)]
    series = weather.get_series(grid.centers, hours[0], hours[-1])
    frames = ["".join(str(int(risk.assess(s.at(hour), plan.load_lb)[0])) for s in series) for hour in hours]
    return {
        "bounds": {"west": grid.west, "south": grid.south, "east": grid.east, "north": grid.north},
        "cols": grid.cols, "rows": grid.rows, "cells": grid.cells,
        "hours": [hour.isoformat(timespec="seconds") for hour in hours],
        "frames": frames,
    }
