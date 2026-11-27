"""The only module that calls outside services over the network."""
import requests
from django.conf import settings

from ..exceptions import QuotaExceeded, UpstreamError

session = requests.Session()


class Rejected(Exception):
    """The service refused the request (a 4xx other than 429)."""

    def __init__(self, status: int, body):
        super().__init__(f"rejected with HTTP {status}")
        self.status = status
        self.body = body


def _body(resp):
    try:
        return resp.json()
    except ValueError:
        return None


def get_json(url: str, params, *, service: str):
    not_responding = UpstreamError(f"{service} is not responding. Try again shortly.")
    try:
        resp = session.get(url, params=params, timeout=settings.OUTSIDE_TIMEOUT_SECONDS)
    except requests.RequestException:
        raise not_responding from None  # the exception text holds the URL, and so the key
    if resp.status_code == 429:
        raise QuotaExceeded(f"{service} is busy. Try again in a minute.")
    if resp.status_code >= 500:
        raise not_responding
    if resp.status_code >= 400:
        raise Rejected(resp.status_code, _body(resp))
    body = _body(resp)
    if body is None:
        raise not_responding
    return body
