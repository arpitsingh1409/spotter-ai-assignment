import pytest
from trips.services.types import Reading
from trips.services.risk import Level as L, wind_level, rain_level, snow_level, assess

@pytest.mark.parametrize("mph,expected", [
    (0, L.LOW), (24.9, L.LOW), (25, L.MODERATE), (34.9, L.MODERATE), (35, L.HIGH),
    (44.9, L.HIGH), (45, L.SEVERE), (54.9, L.SEVERE), (55, L.NO_TRAVEL), (80, L.NO_TRAVEL)])
def test_wind_table(mph, expected):
    assert wind_level(mph, load_lb=0) == expected

@pytest.mark.parametrize("mph,load,expected", [
    (34.9, 45000, L.MODERATE), (35, 40000, L.HIGH), (35, 40001, L.SEVERE), (44.9, 45000, L.SEVERE),
    (45, 30000, L.SEVERE), (45, 30001, L.NO_TRAVEL), (54.9, 30001, L.NO_TRAVEL), (55, 0, L.NO_TRAVEL), (40, 35000, L.HIGH)])
def test_load_rules(mph, load, expected):
    assert wind_level(mph, load) == expected

@pytest.mark.parametrize("v,expected", [
    (0, L.LOW), (0.09, L.LOW), (0.10, L.MODERATE), (0.24, L.MODERATE), (0.25, L.HIGH),
    (0.49, L.HIGH), (0.50, L.SEVERE), (1.00, L.SEVERE), (1.01, L.NO_TRAVEL)])
def test_rain_table(v, expected):
    assert rain_level(v) == expected

@pytest.mark.parametrize("v,expected", [
    (0, L.LOW), (0.49, L.LOW), (0.5, L.MODERATE), (0.99, L.MODERATE), (1.0, L.HIGH),
    (1.99, L.HIGH), (2.0, L.SEVERE), (3.0, L.SEVERE), (3.01, L.NO_TRAVEL)])
def test_snow_table(v, expected):
    assert snow_level(v) == expected

@pytest.mark.parametrize("reading,load,expected", [
    (Reading(5, 8, 0, 0), 0, (L.LOW, "No significant wind, rain or snow")),
    (Reading(20, 38, 0, 0), 0, (L.HIGH, "Wind gusts 38 mph")),
    (Reading(40, 30, 0, 0), 0, (L.HIGH, "Wind 40 mph")),
    (Reading(10, 12, 0.6, 0), 0, (L.SEVERE, "Rain 0.6 in/hr")),
    (Reading(10, 12, 0, 1.2), 0, (L.HIGH, "Snow 1.2 in/hr")),
    (Reading(20, 38, 0.3, 0), 0, (L.HIGH, "Wind gusts 38 mph")),          # tie: wind, then snow, then rain
    (Reading(20, 47, 0, 0), 30001, (L.NO_TRAVEL, "Wind gusts 47 mph with a load over 30,000 lb")),
    (Reading(20, 38, 0, 0), 40001, (L.SEVERE, "Wind gusts 38 mph with a load over 40,000 lb")),
    (Reading(40, 40, 0, 0), 0, (L.HIGH, "Wind 40 mph")),
    # the number shown is the number classified, so it sits on the same side of the threshold as the level
    (Reading(54.6, 0, 0, 0), 0, (L.SEVERE, "Wind 54.6 mph")),
    (Reading(20, 34.6, 0, 0), 0, (L.MODERATE, "Wind gusts 34.6 mph")),
    (Reading(0, 0, 0, 3.04), 0, (L.NO_TRAVEL, "Snow 3.04 in/hr")),
    (Reading(0, 0, 1.004, 0), 0, (L.NO_TRAVEL, "Rain 1.004 in/hr")),
    (Reading(0, 0, 0.246, 0), 0, (L.MODERATE, "Rain 0.246 in/hr"))])
def test_assess(reading, load, expected):
    assert assess(reading, load) == expected

def test_slugs():
    assert [l.slug for l in L] == ["low", "moderate", "high", "severe", "no_travel"]
