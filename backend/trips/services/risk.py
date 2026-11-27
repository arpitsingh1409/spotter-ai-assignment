"""Risk level for one weather reading and a load weight (design doc section 8.4)."""
from bisect import bisect_right
from enum import IntEnum
from math import inf, nextafter

from .types import Reading


class Level(IntEnum):
    LOW = 0
    MODERATE = 1
    HIGH = 2
    SEVERE = 3
    NO_TRAVEL = 4

    @property
    def slug(self) -> str:
        return self.name.lower()


# Each list holds the lowest value of Moderate, High, Severe, No Travel.
# A value on a boundary goes to the higher level; "over X" starts at the next float after X.
# Wind mph: 25 to under 35 Moderate, 35 to under 45 High, 45 to under 55 Severe, 55 and over No Travel.
WIND_MPH = [25, 35, 45, 55]
# Rain in/hr: 0.10 to under 0.25 Moderate, 0.25 to under 0.50 High, 0.50 to 1.00 Severe, over 1.00 No Travel.
RAIN_IN_HR = [0.10, 0.25, 0.50, nextafter(1.0, inf)]
# Snow in/hr: 0.5 to under 1.0 Moderate, 1.0 to under 2.0 High, 2.0 to 3.0 Severe, over 3.0 No Travel.
SNOW_IN_HR = [0.5, 1.0, 2.0, nextafter(3.0, inf)]


def _level(value: float, thresholds: list[float]) -> Level:
    return Level(bisect_right(thresholds, value))


def wind_level(mph: float, load_lb: float) -> Level:
    level = _level(mph, WIND_MPH)
    if level == Level.SEVERE and load_lb > 30_000:
        return Level.NO_TRAVEL  # 45 to under 55 mph with a load over 30,000 lb
    if level == Level.HIGH and load_lb > 40_000:
        return Level.SEVERE     # 35 to under 45 mph with a load over 40,000 lb
    return level


def rain_level(in_hr: float) -> Level:
    return _level(in_hr, RAIN_IN_HR)


def snow_level(in_hr: float) -> Level:
    return _level(in_hr, SNOW_IN_HR)


def assess(reading: Reading, load_lb: float) -> tuple[Level, str]:
    """Worst of wind, rain and snow, with a plain reason. Ties go wind, snow, rain."""
    gusting = reading.gust_mph > reading.wind_mph
    wind = max(reading.wind_mph, reading.gust_mph)
    wind_text = f"Wind gusts {wind:g} mph" if gusting else f"Wind {wind:g} mph"
    wind_lvl = wind_level(wind, load_lb)
    if wind_lvl > wind_level(wind, 0):
        limit = 30_000 if wind_lvl == Level.NO_TRAVEL else 40_000
        wind_text += f" with a load over {limit:,} lb"

    candidates = [
        (wind_lvl, wind_text),
        (snow_level(reading.snow_in_hr), f"Snow {reading.snow_in_hr:g} in/hr"),
        (rain_level(reading.rain_in_hr), f"Rain {reading.rain_in_hr:g} in/hr"),
    ]
    level, reason = max(candidates, key=lambda c: c[0])  # max keeps the first of equals
    if level == Level.LOW:
        return Level.LOW, "No significant wind, rain or snow"
    return level, reason
