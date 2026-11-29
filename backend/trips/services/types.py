from datetime import datetime
from dataclasses import dataclass


@dataclass(frozen=True)
class Reading:
    """One weather reading at a checkpoint. Units: mph, inches per hour."""
    wind_mph: float
    gust_mph: float
    rain_in_hr: float
    snow_in_hr: float


@dataclass(frozen=True)
class Checkpoint:
    mile: float
    lat: float
    lon: float
    eta: datetime


@dataclass
class Route:
    """Three equal-length lists; running totals start at 0. Units: miles, seconds."""
    id: str
    points: list[tuple[float, float]]
    cum_miles: list[float]
    cum_seconds: list[float]

    @property
    def distance_miles(self) -> float:
        return self.cum_miles[-1]

    @property
    def duration_seconds(self) -> float:
        return self.cum_seconds[-1]


@dataclass
class Plan:
    """A trip's routes, kept for follow-up requests. `depart_at` is aware, in the origin's zone."""
    id: str
    depart_at: datetime
    time_zone: str
    load_lb: int
    routes: list[Route]
    truck_lb: int = 0   # empty truck
    gross_lb: int = 0   # load plus truck, capped: the weight the route service was told
