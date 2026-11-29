from rest_framework.exceptions import ValidationError
from trips.exceptions import handler, UpstreamError, QuotaExceeded, PlanNotFound, BadRequest

def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200 and r.json() == {"status": "ok"}

def test_each_error_has_its_status_and_one_sentence():
    for exc, status in [(BadRequest("a"), 400), (PlanNotFound("b"), 404),
                        (UpstreamError("c"), 502), (QuotaExceeded("d"), 503)]:
        r = handler(exc, {})
        assert r.status_code == status and r.data == {"error": str(exc.detail)}

def test_input_errors_become_one_sentence():
    r = handler(ValidationError({"load_lb": ["Load must be between 0 and 80,000 lb."]}), {})
    assert r.status_code == 400 and r.data == {"error": "Load must be between 0 and 80,000 lb."}

def test_too_many_requests_is_a_plain_sentence():
    from rest_framework.exceptions import Throttled
    r = handler(Throttled(wait=12), {})
    assert r.status_code == 429 and r.data == {"error": "Too many requests. Please wait a moment and try again."}

def test_settings_carry_the_spec_values(settings):
    assert (settings.MAX_CHECKPOINTS, settings.MAX_GRID_CELLS, settings.PLAN_TTL_SECONDS) == (380, 200, 3600)

def test_production_refuses_to_start_without_a_secret_key():
    import pytest
    from django.core.exceptions import ImproperlyConfigured
    from config.settings import secret_key
    with pytest.raises(ImproperlyConfigured, match="DJANGO_SECRET_KEY"):
        secret_key(False, {})
    assert secret_key(False, {"DJANGO_SECRET_KEY": "k"}) == "k"
    assert secret_key(True, {}) == "dev-only-insecure-key"

def test_num_proxies_reads_the_environment():
    from config.settings import num_proxies
    assert num_proxies(None) is None and num_proxies("") is None
    assert num_proxies("1") == 1 and num_proxies("0") == 0


def test_a_request_for_an_unknown_host_name_is_refused(client):
    assert client.get("/api/health", HTTP_HOST="evil.example.com").status_code == 400
    assert client.get("/api/health", HTTP_HOST="localhost").status_code == 200
