from datetime import datetime, timezone
from unittest.mock import patch

import pytest

from trips.exceptions import BadRequest, UpstreamError
from trips.services import outside
from trips.services.tomtom import (
    copyright_caption, detour_points, fetch_routes, overlap_fraction, parse_route, suggest_places,
)
from trips.services import tomtom
from trips.services.types import Route


@pytest.fixture(autouse=True)
def _forget_caption():
    tomtom._caption = None

RAW = {"summary": {"lengthInMeters": 333585, "travelTimeInSeconds": 14400},
       "legs": [{"points": [{"latitude": 0, "longitude": 0}, {"latitude": 0, "longitude": 1},
                            {"latitude": 0, "longitude": 2}, {"latitude": 0, "longitude": 3}]}],
       "progress": [{"pointIndex": 0, "travelTimeInSeconds": 0, "distanceInMeters": 0},
                    {"pointIndex": 1, "travelTimeInSeconds": 3600, "distanceInMeters": 111195},
                    {"pointIndex": 3, "travelTimeInSeconds": 14400, "distanceInMeters": 333585}]}


def line(lat):
    """A raw route along a line of latitude, without progress."""
    return {"summary": {"lengthInMeters": 333585, "travelTimeInSeconds": 14400},
            "legs": [{"points": [{"latitude": lat, "longitude": x} for x in range(4)]}]}


DENVER, CHICAGO = (39.7392, -104.9903), (41.8781, -87.6298)
DEPART = datetime(2026, 11, 28, 15, 0, tzinfo=timezone.utc)


def routes(*raws):
    return {"routes": list(raws)}


def test_parse_fills_between_known_totals_by_distance():
    r = parse_route(RAW, "A")
    assert r.id == "A"
    assert r.points == [(0, 0), (0, 1), (0, 2), (0, 3)]
    assert r.cum_seconds == pytest.approx([0, 3600, 9000, 14400])
    assert r.cum_miles == pytest.approx([0, 69.09, 138.19, 207.28], abs=0.05)


def test_parse_without_progress_spreads_time_by_distance():
    raw = {k: v for k, v in RAW.items() if k != "progress"}
    assert parse_route(raw, "A").cum_seconds == pytest.approx([0, 4800, 9600, 14400])


def test_parse_drops_joint_point_and_keeps_progress_indexes_right():
    pts = RAW["legs"][0]["points"]
    raw = {**RAW, "legs": [{"points": pts[:3]}, {"points": pts[2:]}],   # joint (0, 2) twice
           "progress": [*RAW["progress"][:2],
                        {"pointIndex": 4, "travelTimeInSeconds": 14400, "distanceInMeters": 333585}]}
    r = parse_route(raw, "A")
    assert r.points == [(0, 0), (0, 1), (0, 2), (0, 3)]
    assert r.cum_seconds == pytest.approx([0, 3600, 9000, 14400])


def test_three_routes_come_back_as_A_B_C(settings):
    settings.TOMTOM_API_KEY = "test-key"
    with patch.object(outside, "get_json", return_value=routes(RAW, line(5), line(-5))) as get:
        result = fetch_routes(DENVER, CHICAGO, DEPART, 33000)
    assert get.call_count == 1
    assert [r.id for r in result] == ["A", "B", "C"]
    params = get.call_args.args[1]
    assert params["travelMode"] == "truck"
    assert params["vehicleWeight"] == 33000
    assert params["vehicleCommercial"] == "true"
    assert params["maxAlternatives"] == 2
    assert params["departAt"] == "2026-11-28T15:00:00+00:00"
    assert params["extendedRouteRepresentation"] == ["distance", "travelTime"]
    assert params["key"] == "test-key"


def test_one_route_then_detours_fill_up():
    answers = [routes(RAW), routes(line(5)), routes(line(-5))]
    with patch.object(outside, "get_json", side_effect=answers) as get:
        result = fetch_routes(DENVER, CHICAGO, DEPART, 33000)
    assert get.call_count == 3
    assert [r.id for r in result] == ["A", "B", "C"]
    assert "circle(" in get.call_args_list[1].args[0]


def test_failed_detour_calls_keep_the_route_in_hand():
    answers = [routes(RAW), UpstreamError("TomTom is not responding."), UpstreamError("TomTom is not responding.")]
    with patch.object(outside, "get_json", side_effect=answers):
        result = fetch_routes(DENVER, CHICAGO, DEPART, 33000)
    assert [r.id for r in result] == ["A"]


def test_detours_that_repeat_a_route_are_dropped():
    with patch.object(outside, "get_json", side_effect=[routes(RAW)] * 3):
        result = fetch_routes(DENVER, CHICAGO, DEPART, 33000)
    assert len(result) == 1


def test_no_route_is_a_plain_400():
    no_route = outside.Rejected(400, {"detailedError": {"code": "NO_ROUTE_FOUND"}})
    with patch.object(outside, "get_json", side_effect=no_route):
        with pytest.raises(BadRequest) as e:
            fetch_routes(DENVER, CHICAGO, DEPART, 33000)
    assert str(e.value.detail) == "No truck route was found between these two places."


def test_overlap():
    a = parse_route(line(0), "A")
    assert overlap_fraction(a, parse_route(line(0), "B")) == 1.0
    assert overlap_fraction(a, parse_route(line(5), "B")) == 0.0


def test_detour_points_sit_either_side_of_the_midpoint():
    a, b = detour_points((0, 0), (0, 10))
    assert a == pytest.approx((1.5, 5), abs=0.05) and b == pytest.approx((-1.5, 5), abs=0.05)


SEARCH = {"results": [
    {"address": {"freeformAddress": "Denver, CO"}, "position": {"lat": 39.74, "lon": -104.99}},
    {"address": {"freeformAddress": "Denver, NC"}, "position": {"lat": 35.53, "lon": -81.03}},
]}


def test_suggestions():
    with patch.object(outside, "get_json", return_value=SEARCH) as get:
        first = suggest_places("Denv")
        assert suggest_places("Denv") == first
    assert first == [{"label": "Denver, CO", "lat": 39.74, "lon": -104.99},
                     {"label": "Denver, NC", "lat": 35.53, "lon": -81.03}]
    assert get.call_count == 1   # the second answer comes from the server's memory
    params = get.call_args.args[1]
    assert params["countrySet"] == "US" and params["typeahead"] == "true" and params["limit"] == 5


def test_suggestions_share_one_entry_across_spelling_and_spacing():
    with patch.object(outside, "get_json", return_value=SEARCH) as get:
        for text in ["Denv", " denv ", "DENV"]:
            suggest_places(text)
        suggest_places("Den  ver")
        suggest_places("den ver")
    assert get.call_count == 2   # one for "denv", one for "den ver"


def test_a_long_non_ascii_query_is_remembered_without_a_cache_key_warning():
    with patch.object(outside, "get_json", return_value=SEARCH) as get:
        suggest_places("é" * 100)
        suggest_places("é" * 100)
    assert get.call_count == 1


def test_failed_suggestions_are_not_remembered():
    with patch.object(outside, "get_json", side_effect=UpstreamError("down")) as get:
        with pytest.raises(UpstreamError):
            suggest_places("Denv")
    with patch.object(outside, "get_json", return_value=SEARCH) as get:
        assert len(suggest_places("Denv")) == 2
    assert get.call_count == 1


def test_an_empty_suggestion_answer_is_remembered():
    with patch.object(outside, "get_json", return_value={"results": []}) as get:
        assert suggest_places("zzzz") == []
        assert suggest_places("zzzz") == []
    assert get.call_count == 1


CAPTION = {"copyrightsCaption": "Copyright 2026 TomTom International BV"}


def test_caption_is_returned_and_asked_for_only_once():
    with patch.object(outside, "get_json", return_value=CAPTION) as get:
        assert copyright_caption() == "Copyright 2026 TomTom International BV"
        assert copyright_caption() == "Copyright 2026 TomTom International BV"
    assert get.call_count == 1


def test_failed_caption_falls_back_and_is_tried_again():
    with patch.object(outside, "get_json", side_effect=UpstreamError("down")) as get:
        assert copyright_caption() == "© TomTom"
    with patch.object(outside, "get_json", return_value=CAPTION) as get:
        assert copyright_caption() == "Copyright 2026 TomTom International BV"
    assert get.call_count == 1


def test_caption_never_raises_on_odd_answers():
    with patch.object(outside, "get_json", return_value={"nothing": 1}):
        assert copyright_caption() == "© TomTom"


@pytest.mark.parametrize("text", ["", "   ", None])
def test_empty_caption_gives_the_fallback_and_is_tried_again(text):
    with patch.object(outside, "get_json", return_value={"copyrightsCaption": text}):
        assert copyright_caption() == "© TomTom"
    with patch.object(outside, "get_json", return_value=CAPTION) as get:
        assert copyright_caption() == "Copyright 2026 TomTom International BV"
    assert get.call_count == 1
