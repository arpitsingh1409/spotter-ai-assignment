import pytest

from trips.services.geo import haversine_miles, inverse_mercator_y, mercator_y
from trips.services.grid import build_grid

LINE = [(40, -100 + i * 0.05) for i in range(76)]  # about 200 miles west to east along latitude 40


def grid(lines=(LINE,), max_cells=200):
    return build_grid(list(lines), half_width_miles=40, start_cell_miles=10, max_cells=max_cells)


def test_the_grid_covers_the_corridor_and_nothing_far_from_it():
    g = grid()
    assert 0 < len(g.cells) <= 200
    assert g.cells == sorted(set(g.cells))
    assert len(g.centers) == len(g.cells)
    for centre in g.centers:
        assert min(haversine_miles(centre, p) for p in LINE) <= 40 + g.cell_miles
    if g.cell_miles <= 15:
        assert all(haversine_miles((40, lon), (lat, lon)) <= 60 for lat, lon in g.centers if lat > 40)
    assert g.west <= -100 and g.east >= -96.25 and g.south <= 40 <= g.north


def test_rows_are_evenly_spaced_on_the_map():
    g = grid()
    step = (g.east - g.west) / g.cols
    for lat, _ in g.centers:
        rows_down = (mercator_y(g.north) - mercator_y(lat)) / step
        assert rows_down - int(rows_down) == pytest.approx(0.5, abs=1e-6)


def test_squares_grow_until_they_fit_the_cap():
    g = grid(max_cells=20)
    assert len(g.cells) <= 20 and g.cell_miles > 10


def test_a_very_short_trip_still_gets_a_grid():
    g = grid(lines=([(40, -100), (40, -100 + 1 / 53)],))
    assert len(g.cells) >= 1 and g.cols >= 1 and g.rows >= 1


def test_mercator_round_trip():
    assert mercator_y(0) == 0
    assert inverse_mercator_y(mercator_y(41.88)) == pytest.approx(41.88)
