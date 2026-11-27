"""Miles per risk level, average risk, and route ranking (design doc sections 8.5 and 8.6)."""
from dataclasses import dataclass

from .risk import Level


@dataclass(frozen=True)
class Stretch:
    from_mile: float
    to_mile: float
    level: Level


@dataclass(frozen=True)
class RouteScore:
    route_id: str
    miles: dict[Level, float]
    average_risk: float
    duration_seconds: float


def stretches(miles: list[float], levels: list[Level], total_miles: float) -> list[Stretch]:
    """Each checkpoint covers the road halfway to its neighbours; the ends are mile 0 and the route's end."""
    cuts = [0.0] + [(a + b) / 2 for a, b in zip(miles, miles[1:])] + [total_miles]
    return [Stretch(cuts[i], cuts[i + 1], level) for i, level in enumerate(levels)]


def merge(items: list[Stretch]) -> list[Stretch]:
    merged: list[Stretch] = []
    for item in items:
        if merged and merged[-1].level == item.level:
            merged[-1] = Stretch(merged[-1].from_mile, item.to_mile, item.level)
        else:
            merged.append(item)
    return merged


def miles_by_level(items: list[Stretch]) -> dict[Level, float]:
    totals = {level: 0.0 for level in Level}
    for item in items:
        totals[item.level] += item.to_mile - item.from_mile
    return totals


def average_risk(miles: dict[Level, float]) -> float:
    total = sum(miles.values())
    return sum(int(level) * m for level, m in miles.items()) / total if total else 0.0


# (label, value, display format) in ranking order; driving time is the final tie-break.
# Miles are rounded to a tenth so float noise can't decide a ranking or show up in the sentence.
_RULES = [
    ("Fewest No Travel miles", lambda s: round(s.miles[Level.NO_TRAVEL], 1), "{:g}"),
    ("Fewest Severe miles", lambda s: round(s.miles[Level.SEVERE], 1), "{:g}"),
    ("Fewest High miles", lambda s: round(s.miles[Level.HIGH], 1), "{:g}"),
    ("Lowest average risk", lambda s: round(s.average_risk, 2), "{:.2f}"),
]


def _key(score: RouteScore) -> tuple:
    return (*(value(score) for _, value, _ in _RULES), score.duration_seconds)


def rank(scores: list[RouteScore]) -> list[RouteScore]:
    return sorted(scores, key=_key)  # stable: equal routes keep their incoming order


def _duration(minutes: int) -> str:
    """30 min, 2h, 2h 50m."""
    if minutes < 60:
        return f"{minutes} min"
    hours, rest = divmod(minutes, 60)
    return f"{hours}h {rest}m" if rest else f"{hours}h"


def explain(ranked: list[RouteScore]) -> str:
    if len(ranked) < 2:
        return "Only one route was found."
    best, other = ranked[0], ranked[1]
    for label, value, fmt in _RULES:
        if value(best) != value(other):
            return f"{label}: {fmt.format(value(best))} versus {fmt.format(value(other))} on Route {other.route_id}."
    minutes = round((other.duration_seconds - best.duration_seconds) / 60)
    if minutes > 0:
        return f"Same weather risk as Route {other.route_id}, and {_duration(minutes)} faster."
    return f"Same weather risk and driving time as Route {other.route_id}."
