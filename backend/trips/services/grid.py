"""The grid of squares over the corridor around the routes (design doc section 9). Knows nothing about weather.

x is longitude and y is mercator_y(latitude), both in degrees. The map is drawn in Web Mercator, where
one degree of y is as tall on screen as one degree of x is wide. Squares of equal size in (x, y) are
therefore evenly spaced on the map, so a picture with one pixel per square lines up when stretched over it.
Equal steps of latitude would not: they get taller on screen the further north they are.
"""
from dataclasses import dataclass
from math import ceil, cos, floor, radians

from .geo import haversine_miles, inverse_mercator_y, mercator_y

MILES_PER_DEGREE = 69.172  # one degree of latitude; one degree of longitude is this times cos(latitude)


@dataclass
class Grid:
    """`cells` are ascending indexes row * cols + col, row 0 the north row; `centers` are (lat, lon) in that order."""
    west: float
    south: float
    east: float
    north: float
    cols: int
    rows: int
    cells: list[int]
    centers: list[tuple[float, float]]
    cell_miles: float


def _degrees(miles: float, lat: float) -> float:
    """Miles as degrees of x (or of y, the same number on a Mercator map) near a latitude."""
    return miles / (MILES_PER_DEGREE * cos(radians(lat)))


def _samples(line: list[tuple[float, float]], gap_miles: float) -> list[tuple[float, float]]:
    """The line's points, keeping one only when it is at least gap_miles from the last one kept."""
    taken = [line[0]]
    for point in line[1:]:
        if haversine_miles(taken[-1], point) >= gap_miles:
            taken.append(point)
    return taken


def _try(lines, half_width_miles: float, cell_miles: float) -> Grid:
    points = [p for line in lines for p in line]
    lats, xs = [lat for lat, _ in points], [lon for _, lon in points]
    ys = [mercator_y(lat) for lat in lats]
    mid = (min(lats) + max(lats)) / 2
    step, pad = _degrees(cell_miles, mid), _degrees(half_width_miles, mid)
    west, east = floor((min(xs) - pad) / step) * step, ceil((max(xs) + pad) / step) * step
    south_y, north_y = floor((min(ys) - pad) / step) * step, ceil((max(ys) + pad) / step) * step
    cols, rows = round((east - west) / step), round((north_y - south_y) / step)

    def centre(row, col):
        return west + (col + 0.5) * step, north_y - (row + 0.5) * step

    kept = set()
    for line in lines:
        for lat, lon in _samples(line, cell_miles / 2):
            x, y, r = lon, mercator_y(lat), _degrees(half_width_miles, lat)
            kept.add((min(floor((north_y - y) / step), rows - 1), min(floor((x - west) / step), cols - 1)))
            for row in range(max(0, floor((north_y - y - r) / step)), min(rows, ceil((north_y - y + r) / step))):
                for col in range(max(0, floor((x - r - west) / step)), min(cols, ceil((x + r - west) / step))):
                    cx, cy = centre(row, col)
                    if (cx - x) ** 2 + (cy - y) ** 2 <= r ** 2:
                        kept.add((row, col))

    ordered = sorted(kept)  # (row, col) order is the same as index order
    centers = [(inverse_mercator_y(cy), cx) for cx, cy in (centre(row, col) for row, col in ordered)]
    return Grid(west, inverse_mercator_y(south_y), east, inverse_mercator_y(north_y), cols, rows,
                [row * cols + col for row, col in ordered], centers, cell_miles)


def build_grid(lines: list[list[tuple[float, float]]], *, half_width_miles: float,
               start_cell_miles: float, max_cells: int) -> Grid:
    """Squares within half_width_miles of any line, made 25% bigger until there are at most max_cells."""
    cell_miles = start_cell_miles
    while len((grid := _try(lines, half_width_miles, cell_miles)).cells) > max_cells:
        cell_miles *= 1.25
    return grid
