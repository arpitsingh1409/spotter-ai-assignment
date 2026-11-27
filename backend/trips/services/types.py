from dataclasses import dataclass


@dataclass(frozen=True)
class Reading:
    """One weather reading at a checkpoint. Units: mph, inches per hour."""
    wind_mph: float
    gust_mph: float
    rain_in_hr: float
    snow_in_hr: float
