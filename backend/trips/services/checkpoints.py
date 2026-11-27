from bisect import bisect_left
from datetime import datetime, timedelta, timezone

from .types import Checkpoint, Route


HOUR = timedelta(hours=1)


def after(start: datetime, seconds: float) -> datetime:
    """`seconds` of real elapsed time after an aware `start`, in start's zone (safe across clock changes)."""
    return (start.astimezone(timezone.utc) + timedelta(seconds=seconds)).astimezone(start.tzinfo)


def hour_down(t: datetime) -> datetime:
    """The UTC hour at or before t."""
    return t.astimezone(timezone.utc).replace(minute=0, second=0, microsecond=0)


def hour_up(t: datetime) -> datetime:
    """The UTC hour at or after t."""
    down = hour_down(t)
    return down if down == t else down + HOUR


def _miles(distance_miles: float, interval_miles: int) -> list[float]:
    """Start, every interval, and the end (no duplicate end on an exact multiple)."""
    marks = [float(m) for m in range(0, int(distance_miles) + 1, interval_miles)]
    if marks[-1] < distance_miles:
        marks.append(distance_miles)
    return marks


def count_checkpoints(distance_miles: float, interval_miles: int) -> int:
    return len(_miles(distance_miles, interval_miles))


def _at(route: Route, mile: float) -> tuple[float, float, float]:
    """(lat, lon, seconds) at a running mile, straight-line between bracketing points."""
    i = max(1, min(bisect_left(route.cum_miles, mile), len(route.points) - 1))
    m0, m1 = route.cum_miles[i - 1], route.cum_miles[i]
    f = (mile - m0) / (m1 - m0) if m1 > m0 else 0.0
    (la0, lo0), (la1, lo1) = route.points[i - 1], route.points[i]
    s0, s1 = route.cum_seconds[i - 1], route.cum_seconds[i]
    return la0 + f * (la1 - la0), lo0 + f * (lo1 - lo0), s0 + f * (s1 - s0)


def positions(route: Route, interval_miles: int) -> list[tuple[float, float]]:
    """(lat, lon) at the same miles as the checkpoints, without times."""
    return [_at(route, mile)[:2] for mile in _miles(route.distance_miles, interval_miles)]


def place_checkpoints(route: Route, interval_miles: int, depart_at: datetime) -> list[Checkpoint]:
    result = []
    for mile in _miles(route.distance_miles, interval_miles):
        lat, lon, seconds = _at(route, mile)
        result.append(Checkpoint(mile, lat, lon, after(depart_at, seconds)))
    return result
