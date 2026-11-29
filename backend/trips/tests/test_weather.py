from datetime import datetime, timedelta, timezone
from unittest.mock import patch

import pytest

from trips.exceptions import QuotaExceeded, UpstreamError
from trips.services import outside, weather
from trips.services.risk import Level, rain_level
from trips.services.types import Reading

START = datetime(2026, 11, 28, 15, tzinfo=timezone.utc)
END = START + timedelta(hours=3)
GAP = "The weather forecast is missing for part of this trip."
DENVER, CHICAGO = (39.7392, -104.9903), (41.8781, -87.6298)


def body(n_hours=4, **over):
    h = {"time": [int(START.timestamp()) + 3600 * i for i in range(n_hours)],
         "wind_speed_10m": [10.0] * n_hours, "wind_gusts_10m": [20.0] * n_hours,
         "rain": [0.10] * n_hours, "showers": [0.05] * n_hours, "snowfall": [0.0] * n_hours}
    h.update(over)
    return {"latitude": 39.7, "longitude": -105.0, "hourly": h}


@pytest.fixture
def get_json():
    with patch.object(outside, "get_json") as m:
        yield m


def test_one_request_for_all_positions_with_the_right_parameters(get_json):
    get_json.return_value = [body(), body()]
    result = weather.get_series([DENVER, CHICAGO], START, END)
    assert len(result) == 2
    assert get_json.call_count == 1
    url, params = get_json.call_args.args
    assert url == "https://api.open-meteo.com/v1/forecast"
    assert get_json.call_args.kwargs == {"service": weather.SERVICE}
    assert params == {
        "latitude": "39.739,41.878", "longitude": "-104.99,-87.63",
        "hourly": "wind_speed_10m,wind_gusts_10m,rain,showers,snowfall",
        "wind_speed_unit": "mph", "precipitation_unit": "inch", "timeformat": "unixtime",
        "start_hour": "2026-11-28T15:00", "end_hour": "2026-11-28T18:00",
    }


def test_rain_is_rain_plus_showers(get_json):
    get_json.return_value = [body()]
    reading = weather.get_series([DENVER], START, END)[0].at(START)
    assert reading.rain_in_hr == pytest.approx(0.15)
    assert (reading.wind_mph, reading.gust_mph, reading.snow_in_hr) == (10.0, 20.0, 0.0)
    assert isinstance(reading, Reading)


def test_rain_plus_showers_has_no_float_noise(get_json):
    get_json.return_value = [body(rain=[0.09] * 4, showers=[0.01] * 4)]
    rain = weather.get_series([DENVER], START, END)[0].at(START).rain_in_hr
    assert rain == 0.1
    assert rain_level(rain) == Level.MODERATE


def test_nearest_hour(get_json):
    get_json.return_value = [body(wind_speed_10m=[1, 2, 3, 4])]
    series = weather.get_series([DENVER], START, END)[0]
    assert series.at(START + timedelta(minutes=29)).wind_mph == 1
    assert series.at(START + timedelta(minutes=30)).wind_mph == 2


def test_same_request_twice_fetches_once(get_json):
    get_json.return_value = [body()]
    weather.get_series([DENVER], START, END)
    again = weather.get_series([DENVER], START, END)
    assert get_json.call_count == 1
    assert again[0].at(START).wind_mph == 10.0


def test_only_new_positions_are_fetched(get_json):
    get_json.return_value = [body()]
    weather.get_series([DENVER], START, END)
    get_json.return_value = [body(wind_speed_10m=[7] * 4)]
    result = weather.get_series([DENVER, CHICAGO], START, END)
    assert get_json.call_count == 2
    assert get_json.call_args.args[1]["latitude"] == "41.878"
    assert [s.at(START).wind_mph for s in result] == [10.0, 7]


def test_repeated_position_in_one_call_is_fetched_once(get_json):
    get_json.return_value = [body()]
    result = weather.get_series([DENVER, DENVER], START, END)
    assert get_json.call_args.args[1]["latitude"] == "39.739"
    assert len(result) == 2


def test_single_position_answer_as_an_object_not_a_list(get_json):
    get_json.return_value = body()
    assert weather.get_series([DENVER], START, END)[0].at(START).wind_mph == 10.0


def test_a_gap_is_an_error_never_low(get_json):
    get_json.return_value = [body(wind_gusts_10m=[20, None, 20, 20])]
    series = weather.get_series([DENVER], START, END)[0]
    with pytest.raises(UpstreamError, match=GAP):
        series.at(START + timedelta(hours=1))


def test_time_outside_the_window_is_the_same_error(get_json):
    get_json.return_value = [body()]
    series = weather.get_series([DENVER], START, END)[0]
    with pytest.raises(UpstreamError, match=GAP):
        series.at(START + timedelta(hours=10))


def test_busy_service_is_passed_on_and_nothing_is_cached(get_json):
    get_json.side_effect = QuotaExceeded("The free weather service this app uses (Open-Meteo) has reached its limit for this minute. Please try again in a minute.")
    with pytest.raises(QuotaExceeded):
        weather.get_series([DENVER], START, END)
    get_json.side_effect = None
    get_json.return_value = [body()]
    weather.get_series([DENVER], START, END)
    assert get_json.call_count == 2


def test_a_rejected_request_becomes_one_plain_sentence(get_json):
    get_json.side_effect = outside.Rejected(400, {"reason": "bad"})
    with pytest.raises(UpstreamError, match=r"\(Open-Meteo\) is not responding. Try again shortly."):
        weather.get_series([DENVER], START, END)


def test_time_zone_lookup_is_cached(get_json):
    get_json.return_value = {"timezone": "America/Denver", "current": {}}
    assert weather.lookup_time_zone(39.74, -104.99) == "America/Denver"
    assert weather.lookup_time_zone(39.74, -104.99) == "America/Denver"
    assert get_json.call_count == 1
    assert get_json.call_args.args[1]["timezone"] == "auto"


def test_many_positions_are_asked_for_150_at_a_time_and_come_back_in_order(get_json):
    positions = [(30 + i / 100, -100.0) for i in range(350)]
    get_json.side_effect = lambda url, params, service: [
        body(wind_speed_10m=[float(lat)] * 4) for lat in params["latitude"].split(",")]
    result = weather.get_series(positions, START, END)
    sizes = [len(c.args[1]["latitude"].split(",")) for c in get_json.call_args_list]
    assert sizes == [150, 150, 50]
    assert [s.at(START).wind_mph for s in result] == [round(lat, 3) for lat, _ in positions]


def test_time_zone_cache_tells_apart_places_a_few_miles_apart(get_json):
    get_json.side_effect = [{"timezone": "America/Chicago"}, {"timezone": "America/Denver"}]
    assert weather.lookup_time_zone(39.74, -101.0) == "America/Chicago"
    assert weather.lookup_time_zone(39.74, -101.04) == "America/Denver"
