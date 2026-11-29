"""Input checks. Each failure is one plain sentence; trips.exceptions.handler sends the first."""
from datetime import datetime

from rest_framework import serializers

TRUCK = "Empty truck weight must be between 0 and 80,000 lb."
LOAD = "Load must be between 0 and 80,000 lb."
DEPART = "Departure must be a date and time like 2026-11-28T08:00."
SPACING = "Checkpoint spacing must be 10, 25 or 50 miles."
LETTERS = "Type at least 3 letters."
TOO_LONG = "Type at most 100 letters."
PLACE = "Choose a start and an end from the suggestions."


def _all(message, *keys):
    return {key: message for key in ("required", "invalid", "null", "blank", *keys)}


class PlaceQuery(serializers.Serializer):
    q = serializers.CharField(min_length=3, max_length=100,
                              error_messages={**_all(LETTERS, "min_length"), "max_length": TOO_LONG})


class Point(serializers.Serializer):
    lat = serializers.FloatField(min_value=-90, max_value=90, error_messages=_all(PLACE, "min_value", "max_value"))
    lon = serializers.FloatField(min_value=-180, max_value=180, error_messages=_all(PLACE, "min_value", "max_value"))


class PlanRequest(serializers.Serializer):
    origin = Point(error_messages=_all(PLACE))
    destination = Point(error_messages=_all(PLACE))
    depart_at = serializers.CharField(error_messages=_all(DEPART))
    load_lb = serializers.IntegerField(min_value=0, max_value=80_000,
                                       error_messages=_all(LOAD, "min_value", "max_value", "max_string_length"))

    truck_lb = serializers.IntegerField(required=False, min_value=0, max_value=80_000,
                                        error_messages=_all(TRUCK, "min_value", "max_value", "max_string_length"))

    def validate_depart_at(self, value):
        try:
            datetime.strptime(value, "%Y-%m-%dT%H:%M")
        except ValueError:
            raise serializers.ValidationError(DEPART) from None
        return value


class RiskQuery(serializers.Serializer):
    interval_miles = serializers.ChoiceField(choices=[10, 25, 50], error_messages=_all(SPACING, "invalid_choice"))
