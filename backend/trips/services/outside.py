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


# The words a service uses for the limit that was reached, and what to tell the user.
# Open-Meteo refuses with "Minutely", "Hourly" or "Daily API request limit exceeded".
LIMITS = {"minutely": ("this minute", "in a minute"), "hourly": ("this hour", "in an hour"),
          "daily": ("today", "tomorrow")}


def limit_sentence(service: str, body) -> str:
    """Says whose limit was reached and when to come back, so it does not read as this app failing."""
    reason = str(body.get("reason", "")).lower() if isinstance(body, dict) else ""
    for word, (period, come_back) in LIMITS.items():
        if word in reason:
            return f"{service} has reached its limit for {period}. Please try again {come_back}."
    return f"{service} has reached its limit for now. Please try again in a minute."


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
        raise QuotaExceeded(limit_sentence(service, _body(resp)))
    if resp.status_code >= 500:
        raise not_responding
    if resp.status_code >= 400:
        raise Rejected(resp.status_code, _body(resp))
    body = _body(resp)
    if body is None:
        raise not_responding
    return body
