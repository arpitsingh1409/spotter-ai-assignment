from math import asin, asinh, atan, cos, degrees, radians, sin, sinh, sqrt, tan

EARTH_RADIUS_MILES = 3958.8


def haversine_miles(a: tuple[float, float], b: tuple[float, float]) -> float:
    """Great-circle distance between two (lat, lon) points."""
    lat1, lon1, lat2, lon2 = map(radians, (*a, *b))
    h = sin((lat2 - lat1) / 2) ** 2 + cos(lat1) * cos(lat2) * sin((lon2 - lon1) / 2) ** 2
    return 2 * EARTH_RADIUS_MILES * asin(sqrt(h))


def mercator_y(lat: float) -> float:
    """Web Mercator's height on the map for a latitude, in the same degree units as longitude.
    asinh(tan(lat)) equals ln(tan(pi/4 + lat/2)) and is exactly 0 at the equator."""
    return degrees(asinh(tan(radians(lat))))


def inverse_mercator_y(y: float) -> float:
    return degrees(atan(sinh(radians(y))))


def thin(points, cum_miles, min_gap_miles=0.1) -> tuple[list[list[float]], list[float]]:
    """Drop points closer than min_gap_miles (along the road) to the last kept one; keep both ends.
    Returns [lon, lat] pairs, as map libraries want them, and the miles at each."""
    keep = [0]
    for i in range(1, len(points)):
        if i == len(points) - 1 or cum_miles[i] - cum_miles[keep[-1]] >= min_gap_miles:
            keep.append(i)
    line = [[round(points[i][1], 5), round(points[i][0], 5)] for i in keep]
    return line, [round(cum_miles[i], 2) for i in keep]
