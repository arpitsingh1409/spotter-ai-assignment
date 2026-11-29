"""The only code that talks to Open-Meteo. Every position in a request counts against its limits."""
import math
from dataclasses import dataclass
from datetime import datetime, timezone

from django.core.cache import cache

from ..exceptions import UpstreamError
from . import outside
from .types import Reading

URL = "https://api.open-meteo.com/v1/forecast"
# Named in full so a failure or a reached limit reads as the outside service's, not this app's.
SERVICE = "The free weather service this app uses (Open-Meteo)"
HOURLY = "wind_speed_10m,wind_gusts_10m,rain,showers,snowfall"
MAX_PER_REQUEST = 150
FORECAST_TTL = 60 * 60
ZONE_TTL = 30 * 24 * 60 * 60
GAP = "The weather forecast is missing for part of this trip."


@dataclass
class Series:
    """Hourly weather at one position. `start` is the UTC hour of item 0."""
    start: datetime
    wind_mph: list
    gust_mph: list
    rain_in_hr: list
    snow_in_hr: list

    def at(self, when: datetime) -> Reading:
        hours = (when - self.start).total_seconds() / 3600
        i = math.floor(hours + 0.5)  # nearest hour, halves go up
        if not 0 <= i < len(self.wind_mph):
            raise UpstreamError(GAP)
        values = (self.wind_mph[i], self.gust_mph[i], self.rain_in_hr[i], self.snow_in_hr[i])
        if None in values:
            raise UpstreamError(GAP)
        return Reading(*values)


def _series(answer: dict) -> Series:
    try:
        h = answer["hourly"]
        rain = [None if r is None or s is None else round(r + s, 3) for r, s in zip(h["rain"], h["showers"])]
        return Series(datetime.fromtimestamp(h["time"][0], timezone.utc),
                      h["wind_speed_10m"], h["wind_gusts_10m"], rain, h["snowfall"])
    except (KeyError, IndexError, TypeError):
        raise UpstreamError(f"{SERVICE} is not responding. Try again shortly.") from None


def _fetch(positions, window) -> list[Series]:
    params = {
        "latitude": ",".join(str(lat) for lat, _ in positions),
        "longitude": ",".join(str(lon) for _, lon in positions),
        "hourly": HOURLY, "wind_speed_unit": "mph", "precipitation_unit": "inch",
        "timeformat": "unixtime", "start_hour": window[0], "end_hour": window[1],
    }
    try:
        answer = outside.get_json(URL, params, service=SERVICE)
    except outside.Rejected:
        raise UpstreamError(f"{SERVICE} is not responding. Try again shortly.") from None
    answers = answer if isinstance(answer, list) else [answer]  # one position comes back as an object
    if len(answers) != len(positions):
        raise UpstreamError(f"{SERVICE} is not responding. Try again shortly.")
    return [_series(a) for a in answers]


def get_series(positions, start: datetime, end: datetime) -> list[Series]:
    window = tuple(t.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:00") for t in (start, end))
    rounded = [(round(lat, 3), round(lon, 3)) for lat, lon in positions]
    key = lambda p: f"weather:{p[0]}:{p[1]}:{window[0]}:{window[1]}"
    found = cache.get_many([key(p) for p in rounded])
    missing = list(dict.fromkeys(p for p in rounded if key(p) not in found))
    for i in range(0, len(missing), MAX_PER_REQUEST):
        group = missing[i:i + MAX_PER_REQUEST]
        fresh = {key(p): s for p, s in zip(group, _fetch(group, window))}
        cache.set_many(fresh, FORECAST_TTL)
        found.update(fresh)
    return [found[key(p)] for p in rounded]


def lookup_time_zone(lat: float, lon: float) -> str:
    cache_key = f"timezone:{round(lat, 2)}:{round(lon, 2)}"  # about a mile, so a zone line isn't crossed
    name = cache.get(cache_key)
    if name is None:
        params = {"latitude": lat, "longitude": lon, "timezone": "auto", "current": "temperature_2m"}
        try:
            name = outside.get_json(URL, params, service=SERVICE)["timezone"]
        except (outside.Rejected, KeyError, TypeError):
            raise UpstreamError(f"{SERVICE} is not responding. Try again shortly.") from None
        cache.set(cache_key, name, ZONE_TTL)
    return name
