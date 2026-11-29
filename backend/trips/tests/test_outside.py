from unittest.mock import Mock, patch

import pytest
import requests

from trips.exceptions import QuotaExceeded, UpstreamError
from trips.services import outside

URL = "https://example.test/x"


def answer(status, body=None, text=None):
    resp = Mock(status_code=status)
    if body is not None:
        resp.json.return_value = body
    else:
        resp.json.side_effect = ValueError(text)
    return resp


def test_ok_returns_parsed_body_with_timeout():
    with patch.object(outside.session, "get", return_value=answer(200, {"a": 1})) as get:
        assert outside.get_json(URL, {"q": 1}, service="TomTom") == {"a": 1}
    assert get.call_args.kwargs["timeout"] == 15


WEATHER = "The free weather service this app uses (Open-Meteo)"


@pytest.mark.parametrize("reason,sentence", [
    # Open-Meteo's own three refusals, word for word.
    ("Minutely API request limit exceeded. Please try again in one minute.",
     f"{WEATHER} has reached its limit for this minute. Please try again in a minute."),
    ("Hourly API request limit exceeded. Please try again in the next hour.",
     f"{WEATHER} has reached its limit for this hour. Please try again in an hour."),
    ("Daily API request limit exceeded. Please try again tomorrow.",
     f"{WEATHER} has reached its limit for today. Please try again tomorrow."),
    ("something new", f"{WEATHER} has reached its limit for now. Please try again in a minute."),
])
def test_429_says_whose_limit_was_reached_and_which_one(reason, sentence):
    refusal = answer(429, {"error": True, "reason": reason})
    with patch.object(outside.session, "get", return_value=refusal):
        with pytest.raises(QuotaExceeded) as e:
            outside.get_json(URL, {}, service=WEATHER)
    assert str(e.value.detail) == sentence


@pytest.mark.parametrize("body", [{}, None, ["not", "a", "dict"]])
def test_429_with_no_readable_reason_still_names_the_service(body):
    with patch.object(outside.session, "get", return_value=answer(429, body)):
        with pytest.raises(QuotaExceeded) as e:
            outside.get_json(URL, {}, service="TomTom")
    assert str(e.value.detail) == "TomTom has reached its limit for now. Please try again in a minute."


@pytest.mark.parametrize("effect", [
    answer(503, {}),
    requests.ConnectionError("boom"),
    requests.Timeout("slow"),
    answer(200, text="not json"),
])
def test_not_responding(effect):
    kwargs = {"side_effect": effect} if isinstance(effect, Exception) else {"return_value": effect}
    with patch.object(outside.session, "get", **kwargs):
        with pytest.raises(UpstreamError) as e:
            outside.get_json(URL, {}, service="TomTom")
    assert str(e.value.detail) == "TomTom is not responding. Try again shortly."


def test_other_4xx_is_rejected_with_status_and_body():
    with patch.object(outside.session, "get", return_value=answer(400, {"x": 1})):
        with pytest.raises(outside.Rejected) as e:
            outside.get_json(URL, {}, service="TomTom")
    assert e.value.status == 400 and e.value.body == {"x": 1}
