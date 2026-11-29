import os
from pathlib import Path

from django.core.exceptions import ImproperlyConfigured

BASE_DIR = Path(__file__).resolve().parent.parent

# Load backend/.env (plain KEY=VALUE lines) without overriding the real environment.
_env = BASE_DIR / ".env"
if _env.exists():
    for line in _env.read_text().splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip().strip("'\""))


def secret_key(debug, env):
    """The development key is only for local work; production must bring its own."""
    key = env.get("DJANGO_SECRET_KEY", "").strip()
    if key:
        return key
    if debug:
        return "dev-only-insecure-key"
    raise ImproperlyConfigured("DJANGO_SECRET_KEY must be set when DJANGO_DEBUG is off.")


def num_proxies(value):
    """How many proxies sit in front (DRF trusts that many X-Forwarded-For entries); unset means None."""
    return int(value) if value and value.strip() else None


DEBUG = os.environ.get("DJANGO_DEBUG", "1") == "1"
SECRET_KEY = secret_key(DEBUG, os.environ)
ALLOWED_HOSTS = os.environ.get("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1").split(",")

INSTALLED_APPS = ["django.contrib.staticfiles", "rest_framework", "trips"]
MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.middleware.gzip.GZipMiddleware",
    "django.middleware.common.CommonMiddleware",  # refuses requests for a host name not in ALLOWED_HOSTS
]
ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"
DATABASES = {}
USE_TZ = True
TIME_ZONE = "UTC"
STATIC_URL = "static/"
# The built React app; absent in local development (Vite serves it), and WhiteNoise warns about a missing root.
if (BASE_DIR / "static_build").is_dir():
    WHITENOISE_ROOT = BASE_DIR / "static_build"
    WHITENOISE_INDEX_FILE = True
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [],
    "DEFAULT_PERMISSION_CLASSES": [],
    "UNAUTHENTICATED_USER": None,
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_PARSER_CLASSES": ["rest_framework.parsers.JSONParser"],
    "EXCEPTION_HANDLER": "trips.exceptions.handler",
    "DEFAULT_THROTTLE_CLASSES": ["rest_framework.throttling.AnonRateThrottle"],
    "DEFAULT_THROTTLE_RATES": {"anon": "300/min"},
    "NUM_PROXIES": num_proxies(os.environ.get("DJANGO_NUM_PROXIES")),
}

CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
        "OPTIONS": {"MAX_ENTRIES": 20000},
    }
}

TOMTOM_API_KEY = os.environ.get("TOMTOM_API_KEY", "").strip()

MAX_CHECKPOINTS = 380
MAX_GRID_CELLS = 200
CORRIDOR_HALF_WIDTH_MILES = 40
GRID_START_CELL_MILES = 10
PLAN_TTL_SECONDS = 3600
EMPTY_TRUCK_LB = 35000
MAX_GROSS_LB = 80000
MAX_DEPART_AHEAD_DAYS = 13
OUTSIDE_TIMEOUT_SECONDS = 15
