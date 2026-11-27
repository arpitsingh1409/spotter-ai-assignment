from rest_framework import status
from rest_framework.exceptions import APIException, Throttled, ValidationError
from rest_framework.response import Response


class BadRequest(APIException):
    status_code = status.HTTP_400_BAD_REQUEST


class PlanNotFound(APIException):
    status_code = status.HTTP_404_NOT_FOUND


class UpstreamError(APIException):
    status_code = status.HTTP_502_BAD_GATEWAY


class QuotaExceeded(APIException):
    status_code = status.HTTP_503_SERVICE_UNAVAILABLE


def _first_message(detail):
    """Dig the first plain string out of DRF's nested error detail."""
    while isinstance(detail, dict):
        detail = next(iter(detail.values()), "")
    while isinstance(detail, list):
        detail = detail[0] if detail else ""
    return str(detail)


def handler(exc, context):
    """Every error body is {"error": "<one sentence>"}."""
    if isinstance(exc, Throttled):
        message = "Too many requests. Please wait a moment and try again."
    elif isinstance(exc, APIException):
        message = _first_message(exc.detail)
    else:
        return None  # unexpected errors: let Django answer with its own 500
    return Response({"error": message}, status=exc.status_code)
