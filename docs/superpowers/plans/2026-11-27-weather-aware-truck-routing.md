# Weather-Aware Truck Routing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A hosted React + Django app where a truck driver enters origin, destination, departure time and load weight, and sees three routes ranked by weather risk on a map with a 0–48 hour weather picture.

**Architecture:** Django REST API with no database. `POST /api/plans` gets three truck routes from TomTom and keeps them in memory for an hour under a `plan_id`; `GET /api/plans/{id}/risk` places checkpoints, looks up Open-Meteo weather at each one for its arrival hour, applies the brief's rules and ranks; `GET /api/plans/{id}/heatmap` returns a corridor grid with a risk level per square per hour. The React app draws what it is given with MapLibre; it holds no risk rules.

**Tech Stack:** Python 3.14, Django, Django REST Framework, requests, gunicorn, WhiteNoise, pytest + pytest-django. Node 22, React, TypeScript, Vite, Tailwind, MapLibre GL JS, TanStack Query, Vitest. Google Cloud Run. TomTom (routes, address suggestions), Open-Meteo (weather, time zone), OpenFreeMap (map background).

**Spec:** `docs/superpowers/specs/2026-11-27-weather-aware-truck-routing-design.md`. Read it before any task. Section numbers below (for example "spec 8.4") point into it.

## Global Constraints

- Nothing is taken from Arpit's earlier Spotter assignment (`~/Desktop/Spotter`). Do not open that folder.
- The brief's risk table, load rules and four ranking preferences are used exactly as written (spec 8.4, 8.6). They live only in `backend/trips/services/risk.py` and `ranking.py`. The browser never classifies or ranks.
- A missing weather value is an error. It is never treated as Low.
- Every error body is `{ "error": "<one plain-language sentence>" }`. Statuses: 400 bad input, 404 unknown or expired plan, 502 TomTom or Open-Meteo failed, 503 a free allowance is used up.
- Settings, exact values: `MAX_CHECKPOINTS = 350`, `MAX_GRID_CELLS = 200`, `CORRIDOR_HALF_WIDTH_MILES = 40`, `GRID_START_CELL_MILES = 10`, `PLAN_TTL_SECONDS = 3600`, `EMPTY_TRUCK_LB = 35000`, `MAX_GROSS_LB = 80000`, `MAX_DEPART_AHEAD_DAYS = 13`, `OUTSIDE_TIMEOUT_SECONDS = 15`.
- Level names in JSON: `low`, `moderate`, `high`, `severe`, `no_travel`. Numbers 0 to 4 in that order.
- Units: miles, mph, inches per hour, pounds.
- Open-Meteo counts every position as one call (600 a minute, 10,000 a day). Never fetch the same position and time window twice. The test suite makes no live outside calls.
- The TomTom key is read from the environment variable `TOMTOM_API_KEY`. It is never sent to the browser, never committed, and never pasted into chat. Arpit types it into `backend/.env` and into Google's secret store himself.
- Outside services are TomTom, Open-Meteo and OpenFreeMap only. Ask Arpit before adding another.
- All text a user can read is plain language with no jargon.
- Pin the exact versions that get installed (`requirements.txt`, `package-lock.json`).
- One commit per task. `docs/` is part of the repo and is committed (Arpit's decision, 2026-11-27). Do not push, create the GitHub repo, or deploy without Arpit's go-ahead at that step.

## Before starting (Arpit)

1. TomTom key: Arpit has one. `backend/.env` already exists with the line `TOMTOM_API_KEY=`; Arpit pastes the key after the `=` himself (needed from Task 6). No agent may print, quote, overwrite or commit this file.
2. Google Cloud comes later. **Order changed by Arpit on 2026-11-27: build and test locally first, host afterwards.** Task 2 is done after Task 13, right before Task 14. Until then nothing needs a Google account.
3. `docs/` goes into the repo (decided by Arpit on 2026-11-27).

Build order: 1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, then 2, then 14.

## File Structure

```
backend/
  manage.py
  requirements.txt            runtime packages, pinned
  requirements-dev.txt        pytest, pytest-django
  pytest.ini
  .env                        local secrets, git-ignored
  config/settings.py          all settings and the constants above; loads backend/.env if present
  config/urls.py, wsgi.py
  scripts/tomtom_probe.py     one-off check of what TomTom really returns
  trips/
    exceptions.py             BadRequest, PlanNotFound, UpstreamError, QuotaExceeded, handler
    serializers.py            input checks
    views.py, urls.py         the five endpoints
    services/
      types.py                Reading, Route, Checkpoint, Plan
      geo.py                  distances, Mercator maths, thinning a line
      outside.py              the one place that makes outside HTTP calls
      tomtom.py               routes, detour fallback, address suggestions
      weather.py              forecast lookups, per-position cache, time-zone lookup
      checkpoints.py          checkpoint positions and arrival times
      risk.py                 thresholds, load rules, level and reason
      ranking.py              stretches, miles per level, average, order, "why" sentence
      plans.py                create, keep and look up a plan
      assessment.py           builds the /risk answer
      grid.py                 corridor grid
      heatmap.py              builds the /heatmap answer
    tests/test_*.py           one file per module
frontend/
  vite.config.ts              dev proxy /api -> 127.0.0.1:8000
  src/
    main.tsx, App.tsx, index.css
    api/types.ts, api/client.ts
    hooks/useTrip.ts          the three requests
    lib/format.ts, colors.ts, slice.ts, frames.ts, truck.ts   pure helpers, each with a test
    map/createMap.ts, routes.ts, checkpoints.ts, labels.ts, heatmap.ts, trucks.ts
    components/TripForm.tsx, PlaceInput.tsx, IntervalPicker.tsx, RouteCards.tsx,
               Legend.tsx, Banner.tsx, ForecastSlider.tsx, MapView.tsx
Dockerfile, .dockerignore, .gitignore, .env.example, README.md
scripts/deploy.sh
.claude/launch.json           dev servers for preview
```

## Suggested model per task

| Tasks | Work | Builder | Reviewer |
|---|---|---|---|
| 1, 3, 4, 5, 7 | Skeleton, small pure modules | Sonnet | Opus |
| 6, 8, 9 | TomTom, API assembly, grid geometry | Opus | Opus |
| 10, 11, 12, 13 | Map and UI | Opus | Opus |
| 2, 14 | Deploy, live checks, README | Opus, with Arpit at the keyboard for sign-ins | Opus |
| End | Whole-branch review | | Fable |

## Review Focus

Inputs the spec implies but does not spell out, most likely first. Each has a test in the task named.

1. **Origin and destination are the same place, or a trip shorter than one interval.** Expect a plain 400 for the same place, and a valid two-checkpoint route for a short trip. (Tasks 4, 8, 9)
2. **TomTom returns only one route and both detours repeat it.** Expect one route shown, a note saying so, and a sensible `why`. (Tasks 5, 6, 8)
3. **Departure typed as "this morning" when it is already afternoon at the origin.** Expect a 400 that names the current time at the origin. (Task 8)
4. **Open-Meteo returns a gap (null) for an hour, or a single object instead of a list when one position is asked.** Expect a clear error for the gap and no crash for the single object. (Task 7)
5. **No truck route exists between the two places (an island, another continent).** Expect a plain 400, not a 502. (Tasks 6, 8)

---

### Task 1: Walking skeleton

**Files:**
- Create: `backend/manage.py`, `backend/config/{__init__,settings,urls,wsgi}.py`, `backend/trips/{__init__,apps,urls,views,exceptions}.py`, `backend/trips/services/__init__.py`, `backend/trips/tests/{__init__,test_health}.py`, `backend/requirements.txt`, `backend/requirements-dev.txt`, `backend/pytest.ini`
- Create: `frontend/` (Vite React TypeScript app), `frontend/src/map/createMap.ts`, `frontend/src/components/MapView.tsx`
- Create: `.gitignore`, `.env.example`, `.claude/launch.json`

**Interfaces:**
- Produces: `trips.exceptions.BadRequest` (400), `PlanNotFound` (404), `UpstreamError` (502), `QuotaExceeded` (503), each taking one message; `trips.exceptions.handler(exc, context)`; `GET /api/health`; every constant from Global Constraints on `django.conf.settings`; `createMap(container: HTMLElement): maplibregl.Map`.

- [ ] **Step 1: Write the failing tests** in `backend/trips/tests/test_health.py`

```python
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
    assert (settings.MAX_CHECKPOINTS, settings.MAX_GRID_CELLS, settings.PLAN_TTL_SECONDS) == (350, 200, 3600)
```

- [ ] **Step 2: Create the backend.** Virtual environment in `backend/.venv`; install Django, djangorestframework, requests, gunicorn, whitenoise, tzdata, and (dev) pytest, pytest-django; pin with `pip freeze`. Settings: `DATABASES = {}`; installed apps are `django.contrib.staticfiles`, `rest_framework`, `trips`; REST framework has no login classes, `UNAUTHENTICATED_USER = None`, JSON only, `EXCEPTION_HANDLER = "trips.exceptions.handler"`, anonymous rate limit `60/min`; cache is local memory with `MAX_ENTRIES = 20000`; `DJANGO_SECRET_KEY`, `DJANGO_DEBUG`, `DJANGO_ALLOWED_HOSTS` from the environment with safe local defaults; `settings.py` reads `backend/.env` (plain `KEY=VALUE` lines) into `os.environ.setdefault` if the file exists.

- [ ] **Step 3: Run** `cd backend && .venv/bin/pytest -q`. Expected: 5 passed. (All backend commands in this plan run from `backend/`, all frontend commands from `frontend/`.)

- [ ] **Step 4: Create the frontend.** `npm create vite@latest frontend -- --template react-ts`; add `tailwindcss` with its Vite plugin, `maplibre-gl`, `@tanstack/react-query`, `vitest`. Script `"test": "vitest run --passWithNoTests"`. Dev proxy `/api` to `http://127.0.0.1:8000`. `createMap` uses style `https://tiles.openfreemap.org/styles/positron`, centre `[-98.5, 39.8]`, zoom 3.6. `App.tsx` shows the map full-screen. The map is created once and never re-created on re-render.

- [ ] **Step 5: Verify.** `cd frontend && npm run build && npm test` both succeed. Write `.claude/launch.json` with two entries (`backend`: `backend/.venv/bin/python backend/manage.py runserver 8000`; `frontend`: `npm --prefix frontend run dev`, port 5173), start both with the preview tool, and confirm the page shows a US map and `/api/health` answers through the proxy.

- [ ] **Step 6: Commit.** `git init`; `.gitignore` covers `.venv/`, `__pycache__/`, `node_modules/`, `dist/`, `.env`, `backend/static_build/`, `.DS_Store`. Before the first `git add`, run `git status` and confirm `backend/.env` is not listed. Include `docs/`. Message: `chore: project skeleton with health check and base map`.

---

### Task 2: Container and hosting (do this after Task 13)

Moved to the end by Arpit's decision: the app is built and tested locally first. Steps 1 to 3 need only Docker, which is installed on this machine. Steps 4 and 5 need a Google Cloud login (`gcloud auth login`, done by Arpit) and Arpit's go-ahead, because they spend Google credit.

**Files:**
- Create: `Dockerfile`, `.dockerignore`, `scripts/deploy.sh`
- Modify: `backend/config/settings.py` (WhiteNoise, gzip)

**Interfaces:**
- Produces: a public `https://...run.app` URL serving the React build at `/` and the API at `/api/`; `scripts/deploy.sh` as the single command to redeploy.

- [ ] **Step 1: Dockerfile.** Stage 1 `node:22-slim`: `npm ci`, `npm run build`. Stage 2 `python:3.14-slim`: install `requirements.txt`, copy `backend/`, copy the build to `/app/static_build`. Start with `gunicorn config.wsgi --workers 1 --threads 8 --timeout 60 --bind :$PORT`. One worker is required so the in-memory plans are shared (spec 11).

- [ ] **Step 2: Settings.** WhiteNoise middleware after the security middleware with `WHITENOISE_ROOT = BASE_DIR / "static_build"` and `WHITENOISE_INDEX_FILE = True`; Django's `GZipMiddleware` so JSON answers are compressed.

- [ ] **Step 3: Check locally.** `docker build -t truck-weather . && docker run -p 8080:8080 -e PORT=8080 truck-weather`; `curl localhost:8080/api/health` returns `{"status": "ok"}` and `curl -I localhost:8080/` returns 200 with HTML.

- [ ] **Step 4: Write `scripts/deploy.sh`.** Region `us-central1`. It creates (if missing) a network, a subnet, a router, one reserved address, and a NAT gateway that uses that address; stores nothing secret; then runs `gcloud run deploy truck-weather --source . --min-instances 1 --max-instances 1 --allow-unauthenticated --network ... --subnet ... --vpc-egress all-traffic --set-secrets TOMTOM_API_KEY=tomtom-api-key:latest --set-env-vars DJANGO_DEBUG=0,DJANGO_ALLOWED_HOSTS=.run.app`. Before running, read Google's current "Static outbound IP address" page for Cloud Run and match its commands. Arpit creates the secret himself: `gcloud secrets create tomtom-api-key --data-file=-` (a placeholder value is fine until Task 6). The script gives the service's own account read access to that secret.

- [ ] **Step 5: Deploy and verify.** The public URL shows the map; `/api/health` answers. Confirm the outgoing address: run a one-off Cloud Run job with the same network flags that does `curl -s https://api.ipify.org`, and check it prints the reserved address. Write the URL and the address into `docs/superpowers/notes/deploy.md`.

- [ ] **Step 6: Commit.** `chore: container and Cloud Run deploy script`.

---

### Task 3: Risk rules

**Files:**
- Create: `backend/trips/services/types.py`, `backend/trips/services/risk.py`
- Test: `backend/trips/tests/test_risk.py`

**Interfaces:**
- Produces:
  - `types.Reading(wind_mph: float, gust_mph: float, rain_in_hr: float, snow_in_hr: float)` (frozen dataclass)
  - `risk.Level` (IntEnum `LOW=0, MODERATE=1, HIGH=2, SEVERE=3, NO_TRAVEL=4`) with property `slug` returning `"low" | "moderate" | "high" | "severe" | "no_travel"`
  - `risk.wind_level(mph: float, load_lb: float) -> Level`
  - `risk.rain_level(in_hr: float) -> Level`
  - `risk.snow_level(in_hr: float) -> Level`
  - `risk.assess(reading: Reading, load_lb: float) -> tuple[Level, str]`

- [ ] **Step 1: Write the failing tests**

```python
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
    (45, 30000, L.SEVERE), (45, 30001, L.NO_TRAVEL), (54.9, 30001, L.NO_TRAVEL), (55, 0, L.NO_TRAVEL)])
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
    (Reading(10, 12, 0.6, 0), 0, (L.SEVERE, "Rain 0.60 in/hr")),
    (Reading(10, 12, 0, 1.2), 0, (L.HIGH, "Snow 1.2 in/hr")),
    (Reading(20, 38, 0.3, 0), 0, (L.HIGH, "Wind gusts 38 mph")),          # tie: wind, then snow, then rain
    (Reading(20, 47, 0, 0), 30001, (L.NO_TRAVEL, "Wind gusts 47 mph with a load over 30,000 lb")),
    (Reading(20, 38, 0, 0), 40001, (L.SEVERE, "Wind gusts 38 mph with a load over 40,000 lb"))])
def test_assess(reading, load, expected):
    assert assess(reading, load) == expected

def test_slugs():
    assert [l.slug for l in L] == ["low", "moderate", "high", "severe", "no_travel"]
```

- [ ] **Step 2: Run** `.venv/bin/pytest trips/tests/test_risk.py -q`. Expected: fails on import.

- [ ] **Step 3: Implement.** Wind used by `assess` is the higher of `wind_mph` and `gust_mph`; the reason says "Wind gusts" when the gust is the higher one, otherwise "Wind". Wind and gust print as whole numbers, rain with 2 decimals, snow with 1. The thresholds are one small table per condition in the file, each row commented with the brief's wording.

- [ ] **Step 4: Run** the same command. Expected: all pass.

- [ ] **Step 5: Commit.** `feat: risk levels and load rules from the brief`.

---

### Task 4: Checkpoints and arrival times

**Files:**
- Create: `backend/trips/services/geo.py`, `backend/trips/services/checkpoints.py`
- Modify: `backend/trips/services/types.py`
- Test: `backend/trips/tests/test_checkpoints.py`

**Interfaces:**
- Produces:
  - `geo.haversine_miles(a: tuple[float, float], b: tuple[float, float]) -> float` (points are `(lat, lon)`)
  - `types.Route(id: str, points: list[tuple[float, float]], cum_miles: list[float], cum_seconds: list[float])` with properties `distance_miles` and `duration_seconds` (the last items). The three lists have equal length and the running totals start at 0.
  - `types.Checkpoint(mile: float, lat: float, lon: float, eta: datetime)` (frozen)
  - `checkpoints.count_checkpoints(distance_miles: float, interval_miles: int) -> int`
  - `checkpoints.place_checkpoints(route: Route, interval_miles: int, depart_at: datetime) -> list[Checkpoint]`

- [ ] **Step 1: Write the failing tests**

```python
from datetime import datetime, timedelta, timezone
import pytest
from trips.services.types import Route
from trips.services.checkpoints import place_checkpoints, count_checkpoints
from trips.services.geo import haversine_miles

T0 = datetime(2026, 11, 28, 15, 0, tzinfo=timezone.utc)
ROUTE = Route("A", [(0, 0), (0, 1), (0, 2)], [0, 60, 120], [0, 3600, 9000])   # second half is slower

def test_start_every_interval_and_end():
    cps = place_checkpoints(ROUTE, 50, T0)
    assert [c.mile for c in cps] == [0, 50, 100, 120]
    assert [(c.eta - T0).total_seconds() for c in cps] == pytest.approx([0, 3000, 7200, 9000])
    assert cps[1].lat == 0 and cps[1].lon == pytest.approx(50 / 60)

def test_exact_multiple_has_no_extra_end():
    r = Route("A", [(0, 0), (0, 1), (0, 2)], [0, 50, 100], [0, 3000, 6000])
    assert [c.mile for c in place_checkpoints(r, 50, T0)] == [0, 50, 100]

def test_route_shorter_than_one_interval():
    r = Route("A", [(0, 0), (0, 0.1)], [0, 7], [0, 600])
    assert [c.mile for c in place_checkpoints(r, 10, T0)] == [0, 7]

@pytest.mark.parametrize("miles,interval,n", [(120, 50, 4), (100, 50, 3), (7, 10, 2), (1004.2, 25, 42)])
def test_count_matches_placement_rule(miles, interval, n):
    assert count_checkpoints(miles, interval) == n

def test_haversine_one_degree_of_longitude_at_equator():
    assert haversine_miles((0, 0), (0, 1)) == pytest.approx(69.09, abs=0.05)   # Earth radius 3958.8 miles
```

- [ ] **Step 2: Run** `.venv/bin/pytest trips/tests/test_checkpoints.py -q`. Expected: fails on import.

- [ ] **Step 3: Implement.** A checkpoint at mile `m` sits between the two route points whose running miles bracket `m`; its position and its running seconds are filled in straight-line between those two points. `eta = depart_at + seconds`. `count_checkpoints` must agree with `place_checkpoints` for every input.

- [ ] **Step 4: Run** the same command. Expected: all pass.

- [ ] **Step 5: Commit.** `feat: checkpoints with arrival times`.

---

### Task 5: Miles per level, average risk and ranking

**Files:**
- Create: `backend/trips/services/ranking.py`
- Test: `backend/trips/tests/test_ranking.py`

**Interfaces:**
- Consumes: `risk.Level`.
- Produces:
  - `ranking.Stretch(from_mile: float, to_mile: float, level: Level)` (frozen)
  - `ranking.stretches(miles: list[float], levels: list[Level], total_miles: float) -> list[Stretch]` (one per checkpoint)
  - `ranking.merge(items: list[Stretch]) -> list[Stretch]` (joins neighbours of equal level)
  - `ranking.miles_by_level(items: list[Stretch]) -> dict[Level, float]` (all five keys always present)
  - `ranking.average_risk(miles: dict[Level, float]) -> float`
  - `ranking.RouteScore(route_id: str, miles: dict[Level, float], average_risk: float, duration_seconds: float)` (frozen)
  - `ranking.rank(scores: list[RouteScore]) -> list[RouteScore]` (best first)
  - `ranking.explain(ranked: list[RouteScore]) -> str`

- [ ] **Step 1: Write the failing tests**

```python
import pytest
from trips.services.risk import Level as L
from trips.services.ranking import Stretch, stretches, merge, miles_by_level, average_risk, RouteScore, rank, explain

def score(route_id, *, nt=0, sev=0, high=0, avg=0.0, secs=1000):
    miles = {L.LOW: 0, L.MODERATE: 0, L.HIGH: high, L.SEVERE: sev, L.NO_TRAVEL: nt}
    return RouteScore(route_id, miles, avg, secs)

def test_each_checkpoint_speaks_for_halfway_to_its_neighbours():
    s = stretches([0, 25, 50, 75, 100], [L.LOW, L.LOW, L.SEVERE, L.LOW, L.LOW], 100)
    assert (s[0].from_mile, s[0].to_mile) == (0, 12.5)
    assert (s[2].from_mile, s[2].to_mile, s[2].level) == (37.5, 62.5, L.SEVERE)
    assert s[4].to_mile == 100
    m = miles_by_level(s)
    assert m == {L.LOW: 75, L.MODERATE: 0, L.HIGH: 0, L.SEVERE: 25, L.NO_TRAVEL: 0}
    assert average_risk(m) == pytest.approx(0.75)

def test_uneven_last_piece():
    s = stretches([0, 50, 100, 120], [L.LOW] * 4, 120)
    assert [(x.from_mile, x.to_mile) for x in s] == [(0, 25), (25, 75), (75, 110), (110, 120)]

def test_merge_joins_equal_neighbours():
    s = stretches([0, 25, 50, 75, 100], [L.LOW, L.LOW, L.SEVERE, L.LOW, L.LOW], 100)
    assert merge(s) == [Stretch(0, 37.5, L.LOW), Stretch(37.5, 62.5, L.SEVERE), Stretch(62.5, 100, L.LOW)]

@pytest.mark.parametrize("a,b,winner", [
    (score("A", nt=10, secs=100), score("B", sev=100, secs=9000), "B"),      # No Travel first
    (score("A", sev=10), score("B", high=200), "B"),                          # then Severe
    (score("A", high=10, avg=0.1), score("B", avg=0.5), "B"),                 # then High
    (score("A", avg=0.30), score("B", avg=0.20), "B"),                        # then average risk
    (score("A", avg=0.204, secs=100), score("B", avg=0.201, secs=200), "A"),  # averages equal at 2 decimals
    (score("A", secs=200), score("B", secs=100), "B")])                       # then driving time
def test_ranking_order(a, b, winner):
    assert rank([a, b])[0].route_id == winner

def test_why_sentences():
    assert explain(rank([score("A", nt=10), score("B")])) == "Fewest No Travel miles: 0 versus 10 on Route A."
    assert explain(rank([score("A", sev=25), score("B")])) == "Fewest Severe miles: 0 versus 25 on Route A."
    assert explain(rank([score("A", high=120), score("B", high=54)])) == "Fewest High miles: 54 versus 120 on Route A."
    assert explain(rank([score("A", avg=0.30), score("B", avg=0.20)])) == "Lowest average risk: 0.20 versus 0.30 on Route A."
    assert explain(rank([score("A", secs=3600), score("B", secs=1800)])) == "Same weather risk as Route A, and 30 min faster."
    assert explain(rank([score("A"), score("B")])) == "Same weather risk and driving time as Route B."
    assert explain([score("A")]) == "Only one route was found."
```

- [ ] **Step 2: Run** `.venv/bin/pytest trips/tests/test_ranking.py -q`. Expected: fails on import.

- [ ] **Step 3: Implement.** Sort key, in order: No Travel miles, Severe miles, High miles, average risk rounded to 2 decimals, driving seconds. `explain` compares the winner with the runner-up using the first key that differs. Equal keys keep the incoming order.

- [ ] **Step 4: Run** the same command. Expected: all pass.

- [ ] **Step 5: Commit.** `feat: miles per level, average risk, ranking and reason`.

---

### Task 6: TomTom routes and address suggestions

Needs "Before starting" item 1.

**Files:**
- Create: `backend/scripts/tomtom_probe.py`, `backend/trips/services/outside.py`, `backend/trips/services/tomtom.py`, `docs/superpowers/notes/tomtom-probe.md`
- Test: `backend/trips/tests/test_outside.py`, `backend/trips/tests/test_tomtom.py`

**Interfaces:**
- Consumes: `types.Route`, `geo.haversine_miles`, the exception classes, `settings.OUTSIDE_TIMEOUT_SECONDS`, `settings.TOMTOM_API_KEY`.
- Produces:
  - `outside.get_json(url: str, params, *, service: str)` returns parsed JSON. It raises `QuotaExceeded(f"{service} is busy. Try again in a minute.")` on HTTP 429, `UpstreamError(f"{service} is not responding. Try again shortly.")` on a network error, a time-out, HTTP 5xx or unreadable JSON, and `outside.Rejected(status: int, body)` on any other 4xx.
  - `tomtom.fetch_routes(origin: tuple[float, float], destination: tuple[float, float], depart_at: datetime, gross_weight_kg: int) -> list[Route]` returns 1 to 3 routes with ids `"A"`, `"B"`, `"C"`.
  - `tomtom.parse_route(raw: dict, route_id: str) -> Route`
  - `tomtom.overlap_fraction(a: Route, b: Route) -> float`
  - `tomtom.detour_points(origin, destination) -> list[tuple[float, float]]` (two points)
  - `tomtom.suggest_places(query: str) -> list[dict]` returns at most 5 of `{"label": str, "lat": float, "lon": float}`.

- [ ] **Step 1: Probe the real service.** `scripts/tomtom_probe.py` asks for Denver (39.7392, -104.9903) to Chicago (41.8781, -87.6298) and Los Angeles (34.0522, -118.2437) to New York (40.7128, -74.0060) with `travelMode=truck`, `vehicleWeight=33000`, `vehicleCommercial=true`, `maxAlternatives=2`, a `departAt` two hours ahead, `routeRepresentation=polyline`, and `extendedRouteRepresentation=distance` plus `=travelTime`. It prints, per trip: how many routes, points per route, how many `progress` entries and their typical spacing in miles, the response time. It then tries one detour through a `circle(lat,lon,15000)` waypoint and through a plain waypoint, and two suggestion calls for "denv" (Geocoding with `typeahead=true&countrySet=US&limit=5`, and Fuzzy Search with the same). Write what it shows into `docs/superpowers/notes/tomtom-probe.md`: routes returned, progress density, which detour form works with truck mode, which suggestion endpoint answers type-ahead.

- [ ] **Step 2: Read TomTom's terms** in the built-in browser (the page needs a real browser). Add to the notes file the answers to: is a public demo allowed on the free plan; may answers be kept in memory for an hour; may routes be shown on a non-TomTom map; what credit line is required. If routes must be shown on a TomTom map, or a public demo is not allowed, stop and tell Arpit before going on (spec 14).

- [ ] **Step 3: Write the failing tests.** Outside calls are replaced with `unittest.mock.patch`.

```python
# test_outside.py: patch outside's session .get
#   200 with JSON           -> returns the parsed body, and the call used timeout=15
#   429                     -> QuotaExceeded("TomTom is busy. Try again in a minute.")
#   503, ConnectionError, Timeout, body "not json" -> UpstreamError("TomTom is not responding. Try again shortly.")
#   400 with {"x": 1}       -> outside.Rejected with .status == 400 and .body == {"x": 1}

# test_tomtom.py
RAW = {"summary": {"lengthInMeters": 333585, "travelTimeInSeconds": 14400},
       "legs": [{"points": [{"latitude": 0, "longitude": 0}, {"latitude": 0, "longitude": 1},
                            {"latitude": 0, "longitude": 2}, {"latitude": 0, "longitude": 3}]}],
       "progress": [{"pointIndex": 0, "travelTimeInSeconds": 0, "distanceInMeters": 0},
                    {"pointIndex": 1, "travelTimeInSeconds": 3600, "distanceInMeters": 111195},
                    {"pointIndex": 3, "travelTimeInSeconds": 14400, "distanceInMeters": 333585}]}

def test_parse_fills_between_known_totals_by_distance():
    r = parse_route(RAW, "A")
    assert r.points == [(0, 0), (0, 1), (0, 2), (0, 3)]
    assert r.cum_seconds == pytest.approx([0, 3600, 9000, 14400])
    assert r.cum_miles == pytest.approx([0, 69.09, 138.19, 207.28], abs=0.05)

def test_parse_without_progress_spreads_time_by_distance():
    raw = {k: v for k, v in RAW.items() if k != "progress"}
    assert parse_route(raw, "A").cum_seconds == pytest.approx([0, 4800, 9600, 14400])

def test_three_routes_come_back_as_A_B_C():            # get_json returns {"routes": [RAW, RAW2, RAW3]}
    # one outside call; ids == ["A", "B", "C"]; the call's params carry travelMode=truck,
    # vehicleWeight=33000, vehicleCommercial=true, maxAlternatives=2, departAt in ISO form with offset,
    # both extendedRouteRepresentation values, and the key

def test_one_route_then_detours_fill_up():             # first call 1 route, detour calls give two different routes
    # three outside calls in total; three routes returned

def test_detours_that_repeat_a_route_are_dropped():    # detour calls return the same line as the first
    # result has exactly one route

def test_no_route_is_a_plain_400():                    # get_json raises Rejected(400, {"detailedError": {"code": "NO_ROUTE_FOUND"}})
    # raises BadRequest("No truck route was found between these two places.")

def test_overlap():
    # identical routes -> 1.0; a route 5 degrees of latitude away -> 0.0

def test_detour_points_sit_either_side_of_the_midpoint():
    a, b = detour_points((0, 0), (0, 10))
    assert a == pytest.approx((1.5, 5), abs=0.05) and b == pytest.approx((-1.5, 5), abs=0.05)

def test_suggestions():                                # canned body with two results
    # returns [{"label": "Denver, CO", "lat": 39.74, "lon": -104.99}, ...]; a second identical query makes no outside call
```
Write each commented test as real code with the assertions stated.

- [ ] **Step 4: Run** `.venv/bin/pytest trips/tests/test_outside.py trips/tests/test_tomtom.py -q`. Expected: fails on import.

- [ ] **Step 5: Implement.**
  - `outside.py` holds one `requests.Session` and is the only module that calls the network. Other modules call it as `outside.get_json(...)` through the module, so a test can replace it in one place.
  - `parse_route`: join the legs' points (drop the repeated joint point). Between two `progress` entries, share out their distance and time across the points in between in proportion to straight-line distance. Miles are metres divided by 1609.344.
  - If the probe showed `progress` entries more than about 50 miles apart, also ask TomTom for turn-by-turn steps (`instructionsType=coded`) and use each step's point and running time as extra known totals (spec 8.2), with a test like the first one above.
  - `fetch_routes`: one request with `maxAlternatives=2`. For each route still missing, request one route through a detour point (the form the probe showed works) and keep it only if `overlap_fraction` with every kept route is under 0.9. Stop at three.
  - `overlap_fraction(a, b)`: sample `a` every 5 miles; the share of samples within 3 miles of any 5-mile sample of `b`.
  - `detour_points`: the midpoint of the straight line, moved at a right angle by 15% of the line's length, once each way.
  - TomTom's "no route" answers (`NO_ROUTE_FOUND`, `MAP_MATCHING_FAILURE`) become the `BadRequest` above; any other rejection becomes `UpstreamError("TomTom rejected the request.")`.
  - `suggest_places` uses the endpoint the probe chose, US only, and caches each answer for a day under the lower-cased query.

- [ ] **Step 6: Run** the same command. Expected: all pass. Then run the probe once more through `fetch_routes` for Denver to Chicago and note the route count and timing in the notes file.

- [ ] **Step 7: Commit.** `feat: TomTom truck routes with detour fallback and place suggestions`.

---

### Task 7: Weather lookups

**Files:**
- Create: `backend/trips/services/weather.py`
- Test: `backend/trips/tests/test_weather.py`

**Interfaces:**
- Consumes: `outside.get_json`, `types.Reading`, `UpstreamError`. (If Task 6 has not landed, create `outside.py` from Task 6's interface and its `test_outside.py` here.)
- Produces:
  - `weather.Series(start: datetime, wind_mph: list, gust_mph: list, rain_in_hr: list, snow_in_hr: list)`; `start` is the UTC hour of item 0. Method `at(when: datetime) -> Reading` returns the hour nearest `when`.
  - `weather.get_series(positions: list[tuple[float, float]], start: datetime, end: datetime) -> list[Series]`, same order as `positions`.
  - `weather.lookup_time_zone(lat: float, lon: float) -> str`, for example `"America/Denver"`.

- [ ] **Step 1: Write the failing tests** (patch `trips.services.outside.get_json`; clear the cache before each test)

```python
START = datetime(2026, 11, 28, 15, tzinfo=timezone.utc); END = START + timedelta(hours=3)
def body(n_hours=4, **over):   # one position's answer in Open-Meteo's shape
    h = {"time": [int(START.timestamp()) + 3600 * i for i in range(n_hours)],
         "wind_speed_10m": [10.0] * n_hours, "wind_gusts_10m": [20.0] * n_hours,
         "rain": [0.10] * n_hours, "showers": [0.05] * n_hours, "snowfall": [0.0] * n_hours}
    h.update(over); return {"latitude": 39.7, "longitude": -105.0, "hourly": h}

def test_one_request_for_all_positions_with_the_right_parameters():
    # get_json returns [body(), body()]; call get_series([(39.7392, -104.9903), (41.8781, -87.6298)], START, END)
    # exactly one outside call; its params: latitude "39.739,41.878", longitude "-104.99,-87.63",
    # hourly "wind_speed_10m,wind_gusts_10m,rain,showers,snowfall", wind_speed_unit "mph",
    # precipitation_unit "inch", timeformat "unixtime", start_hour "2026-11-28T15:00", end_hour "2026-11-28T18:00"

def test_rain_is_rain_plus_showers():
    # series.at(START) == Reading(10.0, 20.0, 0.15 (approx), 0.0)

def test_nearest_hour():
    # wind_speed_10m [1, 2, 3, 4]: at(START + 29 min).wind_mph == 1; at(START + 30 min).wind_mph == 2

def test_same_request_twice_fetches_once(); def test_only_new_positions_are_fetched():
    # second call with one old and one new position sends only the new one

def test_repeated_position_in_one_call_is_fetched_once()
def test_single_position_answer_as_an_object_not_a_list():     # get_json returns body(), not [body()]
def test_a_gap_is_an_error_never_low():                         # wind_gusts_10m [20, None, 20, 20]
    # series.at(START + 1 h) raises UpstreamError("The weather forecast is missing for part of this trip.")
def test_time_outside_the_window_is_the_same_error()
def test_busy_service_is_passed_on_and_nothing_is_cached():     # get_json raises QuotaExceeded
def test_time_zone_lookup_is_cached():                          # get_json returns {"timezone": "America/Denver", ...}
```
Write each as real code with the assertions stated.

- [ ] **Step 2: Run** `.venv/bin/pytest trips/tests/test_weather.py -q`. Expected: fails on import.

- [ ] **Step 3: Implement.** URL `https://api.open-meteo.com/v1/forecast`, service name `"The weather service"`. Positions are rounded to 3 decimals; that rounded pair plus the window is the cache key; lifetime one hour. Uncached positions go out in groups of at most 150 per request. `lookup_time_zone` asks for one position with `timezone=auto&current=temperature_2m`, rounds the position to 1 decimal for its cache key and keeps it 30 days.

- [ ] **Step 4: Run** the same command. Expected: all pass.

- [ ] **Step 5: Commit.** `feat: Open-Meteo lookups with per-position cache`.

---

### Task 8: Plans and the API

**Files:**
- Create: `backend/trips/services/plans.py`, `backend/trips/services/assessment.py`, `backend/trips/serializers.py`
- Modify: `backend/trips/services/types.py`, `backend/trips/services/geo.py`, `backend/trips/views.py`, `backend/trips/urls.py`
- Test: `backend/trips/tests/test_plans.py`, `backend/trips/tests/test_api.py`

**Interfaces:**
- Consumes: everything from Tasks 3 to 7.
- Produces:
  - `types.Plan(id: str, depart_at: datetime, time_zone: str, load_lb: int, routes: list[Route])`; `depart_at` is aware, in the origin's zone.
  - `geo.thin(points, cum_miles, min_gap_miles=0.1) -> tuple[list[list[float]], list[float]]` returns `[[lon, lat], ...]` rounded to 5 decimals and the matching miles; first and last points are always kept.
  - `plans.now() -> datetime` (UTC; tests patch it)
  - `plans.create_plan(origin: tuple[float, float], destination: tuple[float, float], depart_at_local: str, load_lb: int) -> Plan`
  - `plans.get_plan(plan_id: str) -> Plan` raises `PlanNotFound("This plan has expired. Please search again.")`
  - `plans.allowed_intervals(plan: Plan) -> list[int]`
  - `assessment.assess_plan(plan: Plan, interval_miles: int) -> dict` (the `/risk` body, spec 7.3)
  - Endpoints: `GET /api/places?q=`, `POST /api/plans`, `GET /api/plans/<plan_id>/risk?interval_miles=`, with bodies as in spec 7.1 to 7.3.

- [ ] **Step 1: Write the failing tests.** Patch `tomtom.fetch_routes`, `weather.lookup_time_zone` (returns `"America/Denver"`), `plans.now` (returns 2026-11-28 12:00 UTC, which is 5:00 AM in Denver), and either `weather.get_series` or `outside.get_json` as noted. Use two or three small made-up `Route`s about 120 miles long.

```python
# test_plans.py
#  create_plan(DENVER, CHICAGO, "2026-11-28T08:00", 38000):
#     plan.depart_at.isoformat() == "2026-11-28T08:00:00-07:00"; plan.time_zone == "America/Denver"
#     fetch_routes was called with gross_weight_kg == round((38000 + 35000) * 0.45359237)
#     get_plan(plan.id) returns an equal plan
#  load 60000 -> gross weight capped: round(80000 * 0.45359237)
#  same place twice              -> BadRequest("Origin and destination are the same place.")
#  "2026-11-28T03:00" (2 h ago)  -> BadRequest("That departure time has already passed at the origin (it is Nov 28, 5:00 AM there).")
#  "2026-11-28T04:30" (30 min ago) is accepted
#  "2026-12-12T08:00"            -> BadRequest("Departure can be at most 13 days ahead, because the weather forecast ends after 16 days.")
#  a route lasting over 72 hours -> BadRequest("This trip is too long to forecast.")
#  get_plan("nope")              -> PlanNotFound("This plan has expired. Please search again.")
#  allowed_intervals: with settings.MAX_CHECKPOINTS = 12 and three 120-mile routes -> [50]; with 350 -> [10, 25, 50]
#  thin: points closer than 0.1 mile are dropped, ends kept, output is [lon, lat]

# test_api.py (pytest-django client, JSON)
#  POST /api/plans valid -> 200; keys plan_id, depart_at, origin_time_zone, allowed_intervals, note, routes;
#     each route has id, distance_miles, duration_seconds, arrive_at, geometry, geometry_miles
#     and len(geometry) == len(geometry_miles)
#  POST with load_lb -1 or 80001 -> 400 {"error": "Load must be between 0 and 80,000 lb."}
#  POST with depart_at "tomorrow" -> 400 with an "error" sentence
#  fetch_routes returns one route -> note == "Only 1 truck route was found for this trip."
#  fetch_routes returns two routes -> note == "Only 2 different truck routes were found for this trip."
#  fetch_routes raises BadRequest("No truck route was found between these two places.") -> 400 with that sentence
#  GET risk?interval_miles=25 (get_series returns calm weather) -> every level "low"; travel_advised true;
#     recommended_route_id is the fastest route; each route has checkpoints, stretches, miles_by_level
#     (five keys, summing to distance_miles), average_risk 0, rank; ranks are 1, 2, 3
#  GET risk where route A's weather has gusts 60 at every hour -> A ranks last, its levels are "no_travel"
#  GET risk where every route has gusts 60 -> travel_advised false
#  GET risk with one route -> why == "Only one route was found."
#  GET risk?interval_miles=20 -> 400 {"error": "Checkpoint spacing must be 10, 25 or 50 miles."}
#  GET risk?interval_miles=10 with settings.MAX_CHECKPOINTS = 12 -> 400
#     {"error": "10-mile spacing needs more weather lookups than the free weather service allows for a trip this long. Choose 50 miles."}
#  GET risk for an unknown plan -> 404 {"error": "This plan has expired. Please search again."}
#  get_series raises QuotaExceeded("The weather service is busy. Try again in a minute.") -> 503 with that sentence
#  with real weather.get_series and outside.get_json patched: risk at 25 then at 50 -> get_json was called once
#  two routes sharing their first checkpoint -> that position is requested once
#  GET /api/places?q=de -> 400 {"error": "Type at least 3 letters."}; ?q=denv -> the list from suggest_places
```
Write each line as real code with the assertions stated.

- [ ] **Step 2: Run** `.venv/bin/pytest trips/tests/test_plans.py trips/tests/test_api.py -q`. Expected: fails on import.

- [ ] **Step 3: Implement.**
  - `create_plan`: same-place check (under 1 mile apart); time zone from `weather.lookup_time_zone(origin)`; read `depart_at_local` (`YYYY-MM-DDTHH:MM`) as clock time in that zone; allow up to one hour in the past; gross weight `min(load_lb + EMPTY_TRUCK_LB, MAX_GROSS_LB)` in kilograms; `tomtom.fetch_routes`; id from `secrets.token_urlsafe(8)`; keep in the cache as `plan:<id>` for `PLAN_TTL_SECONDS`.
  - `allowed_intervals`: each of 10, 25, 50 whose `count_checkpoints` summed over the plan's routes is at most `MAX_CHECKPOINTS`. The refusal sentence lists the allowed ones ("Choose 25 or 50 miles." / "Choose 50 miles.").
  - `assess_plan`: place checkpoints per route; one `weather.get_series` call for the distinct checkpoint positions of all routes, from the departure hour (rounded down) to the last arrival hour (rounded up) plus one; `risk.assess` per checkpoint at its arrival time; `ranking.stretches`, `merge`, `miles_by_level`, `average_risk`, `rank`, `explain`. Miles and `average_risk` are rounded to 2 decimals in the answer. `travel_advised` is false when the top route has any No Travel miles.
  - Serializers give the input sentences shown in the tests. Views only check input, call a service and return its answer.

- [ ] **Step 4: Run** `.venv/bin/pytest -q`. Expected: everything passes.

- [ ] **Step 5: Try it live** (needs the TomTom key): start the server, `POST /api/plans` for Denver to Chicago two hours ahead, then `GET` its risk at 25 miles. Note in `docs/superpowers/notes/tomtom-probe.md` the number of routes, checkpoints, response times, and how many positions went to Open-Meteo.

- [ ] **Step 6: Commit.** `feat: plan, risk and places endpoints`.

---

### Task 9: Corridor grid and weather frames

**Files:**
- Create: `backend/trips/services/grid.py`, `backend/trips/services/heatmap.py`
- Modify: `backend/trips/services/geo.py`, `backend/trips/views.py`, `backend/trips/urls.py`
- Test: `backend/trips/tests/test_grid.py`, `backend/trips/tests/test_heatmap.py`

**Interfaces:**
- Consumes: `types.Plan`, `weather.get_series`, `risk.assess`, the grid settings.
- Produces:
  - `geo.mercator_y(lat: float) -> float` and `geo.inverse_mercator_y(y: float) -> float` (y in degrees: `degrees(ln(tan(pi/4 + radians(lat)/2)))`)
  - `grid.Grid(west, south, east, north, cols, rows, cells: list[int], centers: list[tuple[float, float]], cell_miles: float)`; `cells` are ascending indexes `row * cols + col` with row 0 the north row; `centers` are `(lat, lon)` in the same order.
  - `grid.build_grid(lines: list[list[tuple[float, float]]], *, half_width_miles: float, start_cell_miles: float, max_cells: int) -> Grid`
  - `heatmap.heatmap_for_plan(plan: Plan) -> dict` (the `/heatmap` body, spec 7.4)
  - Endpoint `GET /api/plans/<plan_id>/heatmap`.

- [ ] **Step 1: Write the failing tests**

```python
# test_grid.py   LINE = 200-mile west-to-east line at latitude 40: [(40, -100 + i * 0.05) for i in range(76)]
#  g = build_grid([LINE], half_width_miles=40, start_cell_miles=10, max_cells=200)
#     0 < len(g.cells) <= 200; g.cells is sorted with no repeats; len(g.centers) == len(g.cells)
#     every centre is within 40 + g.cell_miles miles of the nearest LINE point
#     no centre is more than 60 miles north of latitude 40 when g.cell_miles <= 15
#     g.west <= -100 and g.east >= -96.25 and g.south <= 40 <= g.north
#     rows are evenly spaced on the map: for every centre, (mercator_y(g.north) - mercator_y(lat)) / step
#        is a whole number plus 0.5 (within 1e-6), where step = (g.east - g.west) / g.cols
#  build_grid(..., max_cells=20): len(cells) <= 20 and cell_miles > 10
#  two points one mile apart: at least one cell, cols >= 1, rows >= 1, no error
#  mercator_y(0) == 0; inverse_mercator_y(mercator_y(41.88)) == approx(41.88)

# test_heatmap.py   patch weather.get_series to return one Series per centre, 49 hours long
#  calm weather: 49 frames, each a string of "0" as long as cells; hours[0] is the departure hour rounded down,
#     written with the origin's offset; len(hours) == 49; bounds, cols, rows, cells match the grid
#  the first square has gusts 60 at hour 5 only: frames[5][0] == "4" and frames[4][0] == "0"
#  load rule reaches the picture: gusts 47 everywhere, plan.load_lb = 30001 -> every digit is "4"; with 30000 -> "3"
#  get_series was asked for g.centers from the departure hour to 48 hours later
#  GET /api/plans/<id>/heatmap -> 200 with keys bounds, cols, rows, cells, hours, frames; unknown plan -> 404
```
Write each line as real code with the assertions stated.

- [ ] **Step 2: Run** `.venv/bin/pytest trips/tests/test_grid.py trips/tests/test_heatmap.py -q`. Expected: fails on import.

- [ ] **Step 3: Implement `build_grid`** with this method, because the tests alone do not pin it:

```
x = longitude, y = mercator_y(latitude)
mid = middle of the lines' latitude range
step = cell_miles / (69.172 * cos(mid))        # one square, in degrees of longitude; the same number is used for y
pad  = half_width_miles / (69.172 * cos(mid))
west = floor((min_x - pad) / step) * step;  east = ceil((max_x + pad) / step) * step      (same for south_y, north_y)
cols = round((east - west) / step);         rows = round((north_y - south_y) / step)
walk each line, taking a point at least cell_miles / 2 after the last one taken:
    r = half_width_miles / (69.172 * cos(point latitude))
    keep the square the point is in, and every square whose centre is within r of the point
if more than max_cells squares are kept: cell_miles *= 1.25 and start again
index = row * cols + col, row 0 at north_y; centre latitude = inverse_mercator_y(north_y - (row + 0.5) * step)
south = inverse_mercator_y(south_y); north = inverse_mercator_y(north_y)
```

- [ ] **Step 4: Implement `heatmap_for_plan`.** Grid from the plan's route points with the three grid settings; one `weather.get_series` call for the centres; for each of the 49 hours, one digit per kept square from `risk.assess(series.at(hour), plan.load_lb)`.

- [ ] **Step 5: Run** `.venv/bin/pytest -q`. Expected: everything passes.

- [ ] **Step 6: Commit.** `feat: corridor grid and weather frames endpoint`.

---

### Task 10: Search form and routes on the map

**Files:**
- Create: `frontend/src/api/types.ts`, `api/client.ts`, `hooks/useTrip.ts`, `lib/format.ts`, `lib/colors.ts`, `map/routes.ts`, `components/TripForm.tsx`, `PlaceInput.tsx`, `RouteCards.tsx`, `Banner.tsx`
- Modify: `frontend/src/App.tsx`, `components/MapView.tsx`, `index.css`
- Test: `frontend/src/lib/format.test.ts`, `frontend/src/api/client.test.ts`

**Interfaces:**
- Consumes: the API of Tasks 8 and 9; `createMap`.
- Produces, in `api/types.ts`:

```ts
export type Level = 'low' | 'moderate' | 'high' | 'severe' | 'no_travel'
export interface Place { label: string; lat: number; lon: number }
export interface TripInput { origin: Place; destination: Place; depart_at: string; load_lb: number }
export interface PlanRoute { id: string; distance_miles: number; duration_seconds: number; arrive_at: string
  geometry: [number, number][]; geometry_miles: number[] }
export interface Plan { plan_id: string; depart_at: string; origin_time_zone: string
  allowed_intervals: number[]; note: string | null; routes: PlanRoute[] }
export interface CheckpointRisk { mile: number; lat: number; lon: number; eta: string; wind_mph: number
  gust_mph: number; rain_in_hr: number; snow_in_hr: number; level: Level; reason: string }
export interface Stretch { from_mile: number; to_mile: number; level: Level }
export interface RouteRisk { id: string; checkpoints: CheckpointRisk[]; stretches: Stretch[]
  miles_by_level: Record<Level, number>; average_risk: number; rank: number }
export interface Risk { routes: RouteRisk[]; recommended_route_id: string; travel_advised: boolean; why: string }
export interface Heatmap { bounds: { west: number; south: number; east: number; north: number }
  cols: number; rows: number; cells: number[]; hours: string[]; frames: string[] }
```
  - `api/client.ts`: `class ApiError extends Error { status: number }`; `suggestPlaces(q)`, `createPlan(input)`, `getRisk(planId, interval)`, `getHeatmap(planId)`, each returning a promise of the type above.
  - `lib/colors.ts`: `LEVELS: Level[]` in order, `LEVEL_COLOR: Record<Level, string>`, `LEVEL_LABEL: Record<Level, string>` ("Low", "Moderate", "High", "Severe", "No Travel"). Every coloured thing in the app reads from here.
  - `lib/format.ts`: `formatDuration(seconds)`, `formatMiles(miles)`, `formatInZone(iso, timeZone)`.
  - `hooks/useTrip.ts`: `useTrip()` returns `{ submit(input: TripInput): void, plan?: Plan, planLoading: boolean, error: string | null }`. Tasks 11 and 12 add to it.
  - `map/routes.ts`: `showRoutes(map, plan: Plan | undefined, risk: Risk | undefined, selectedId: string | null): void` (safe to call repeatedly) and `fitToRoutes(map, plan: Plan): void`.

- [ ] **Step 1: Set the look.** Use the frontend-design skill to choose type, spacing and the five risk colours (green, yellow, orange, red, purple family, readable on the light map and for colour-blind users). Record them as CSS variables in `index.css` and in `lib/colors.ts`. Layout per spec section 2: panel on the left, map filling the rest; on a phone the panel stacks above the map.

- [ ] **Step 2: Write the failing tests**

```ts
// lib/format.test.ts
expect(formatDuration(54600)).toBe('15h 10m'); expect(formatDuration(1800)).toBe('30m')
expect(formatMiles(1004.2)).toBe('1,004 mi')
expect(formatInZone('2026-11-28T15:00:00Z', 'America/Denver')).toBe('Sat, Nov 28, 8:00 AM MST')
// api/client.test.ts (fetch replaced by a stub)
// 400 with {"error": "Load must be between 0 and 80,000 lb."} -> rejects with ApiError, message that sentence, status 400
// 500 with an HTML body -> rejects with ApiError, message "Something went wrong. Please try again."
// a network failure -> rejects with ApiError, message "Could not reach the server. Check your connection."
// 200 -> resolves with the parsed body
```

- [ ] **Step 3: Run** `npm test`. Expected: fails on import.

- [ ] **Step 4: Build it.**
  - `PlaceInput`: asks for suggestions 300 ms after the last keystroke, from 3 letters; arrow keys and Enter pick one; a place counts only once picked.
  - `TripForm`: From, To, Leave (`<input type="datetime-local">`, default the next full hour), Load in pounds (default 38,000), button "Find safest route". Under the Leave field: "Time at the origin."
  - `useTrip.submit` creates the plan with TanStack Query; a new submit replaces the old one, and a late answer for an old submit is ignored.
  - Routes draw as grey lines; the map moves to fit them; `RouteCards` shows each route's name, miles and driving time, and the plan's `note` if any.
  - Errors show in `Banner` with the server's sentence.

- [ ] **Step 5: Verify.** `npm test` and `npm run build` pass. In the preview: typing "denv" offers Denver; Denver to Chicago draws the routes and three cards; a load of 90,000 shows the server's sentence; the map is not re-created between searches.

- [ ] **Step 6: Commit.** `feat: trip form, place suggestions and routes on the map`.

---

### Task 11: Risk, checkpoints and the recommendation

**Files:**
- Create: `frontend/src/lib/slice.ts`, `map/checkpoints.ts`, `map/labels.ts`, `components/IntervalPicker.tsx`, `Legend.tsx`
- Modify: `hooks/useTrip.ts`, `map/routes.ts`, `components/RouteCards.tsx`, `Banner.tsx`, `MapView.tsx`, `App.tsx`
- Test: `frontend/src/lib/slice.test.ts`

**Interfaces:**
- Consumes: Task 10's types, `getRisk`, `showRoutes`.
- Produces:
  - `lib/slice.ts`: `sliceLine(geometry: [number, number][], miles: number[], from: number, to: number): [number, number][]` and `pointAtMile(geometry, miles, mile): [number, number]`.
  - `useTrip()` gains `risk?: Risk`, `riskLoading: boolean`, `interval: number`, `setInterval(n: number): void`, `selectedId: string | null`, `select(id: string): void`.
  - `map/checkpoints.ts`: `showCheckpoints(map, risk: Risk | undefined, selectedId: string | null, timeZone: string): void`.
  - `map/labels.ts`: `showLabels(map, plan: Plan | undefined, risk: Risk | undefined, onSelect: (id: string) => void): void`.

- [ ] **Step 1: Write the failing tests**

```ts
const line: [number, number][] = [[0, 0], [1, 0], [2, 0]]; const miles = [0, 10, 20]
expect(sliceLine(line, miles, 5, 15)).toEqual([[0.5, 0], [1, 0], [1.5, 0]])
expect(sliceLine(line, miles, 0, 20)).toEqual(line)
expect(sliceLine(line, miles, 12, 12)).toEqual([[1.2, 0], [1.2, 0]])
expect(pointAtMile(line, miles, 5)).toEqual([0.5, 0])
expect(pointAtMile(line, miles, 99)).toEqual([2, 0])      // past the end stays at the end
```

- [ ] **Step 2: Run** `npm test`. Expected: fails on import.

- [ ] **Step 3: Build it.**
  - When a plan arrives, ask for its risk at the current interval (default 25, or the largest allowed one if 25 is not allowed). Changing the interval asks again; answers already received are kept, so going back is instant.
  - A 404 from risk means the plan expired: create the plan again once, silently, then ask again.
  - Each route line is cut with `sliceLine` into its `stretches` and coloured from `LEVEL_COLOR`. The selected route is drawn on top at full strength; the others are thinner and faded.
  - A dot per checkpoint of the selected route, coloured by level. Clicking a dot opens a small box: mile, arrival time (`formatInZone` with `plan.origin_time_zone`), wind, gusts, rain, snow, level, and the server's `reason`.
  - A small label on each route at its halfway point (`pointAtMile`): route name, driving time, miles, and a dot in the colour of its worst level. Clicking it selects the route.
  - Cards: a bar split by `miles_by_level`, rank order, a "Recommended" badge on `recommended_route_id` with the server's `why` under it. The recommended route is selected when risk arrives. Clicking a card or a line selects that route.
  - `IntervalPicker`: 10, 25, 50. Choices not in `plan.allowed_intervals` are greyed out with the hint "Not available for a trip this long on the free weather service."
  - When `travel_advised` is false, a banner above the cards: "Travel not advised at this departure time".
  - `Legend` with the five levels. Under the cards: "Arrival times assume continuous driving, with no rest breaks."

- [ ] **Step 4: Verify.** `npm test` and `npm run build` pass. In the preview, for Denver to Chicago: lines colour in, dots appear, one card is recommended with a reason, switching 10/25/50 re-colours without the routes being asked for again (check the network list: no new `POST /api/plans`), and returning to 25 makes no request at all.

- [ ] **Step 5: Commit.** `feat: risk colours, checkpoints, route summaries and recommendation`.

---

### Task 12: Weather colours, slider and truck markers

**Files:**
- Create: `frontend/src/lib/frames.ts`, `lib/truck.ts`, `map/heatmap.ts`, `map/trucks.ts`, `components/ForecastSlider.tsx`
- Modify: `hooks/useTrip.ts`, `components/MapView.tsx`, `App.tsx`
- Test: `frontend/src/lib/frames.test.ts`, `frontend/src/lib/truck.test.ts`

**Interfaces:**
- Consumes: `getHeatmap`, `Heatmap`, `Risk`, `pointAtMile`, `LEVEL_COLOR`.
- Produces:
  - `lib/frames.ts`: `paintFrame(cols: number, rows: number, cells: number[], frame: string, palette: [number, number, number, number][]): Uint8ClampedArray` (RGBA, 4 bytes per square, row 0 first).
  - `lib/truck.ts`: `mileAtTime(checkpoints: { mile: number; eta: string }[], timeMs: number): number | null`.
  - `map/heatmap.ts`: `showHeatmap(map, heatmap: Heatmap | undefined, hour: number): void`.
  - `map/trucks.ts`: `showTrucks(map, plan: Plan | undefined, risk: Risk | undefined, timeMs: number | null): void`.
  - `useTrip()` gains `heatmap?: Heatmap`, `heatmapLoading: boolean`.

- [ ] **Step 1: Write the failing tests**

```ts
// frames.test.ts
const palette = [[0, 160, 0, 70], [1, 1, 1, 1], [2, 2, 2, 2], [220, 38, 38, 200], [4, 4, 4, 4]] as [number, number, number, number][]
expect(Array.from(paintFrame(2, 1, [1], '3', palette))).toEqual([0, 0, 0, 0, 220, 38, 38, 200])   // outside the corridor is see-through
expect(Array.from(paintFrame(2, 2, [0, 3], '03', palette))).toEqual([0, 160, 0, 70, 0, 0, 0, 0, 0, 0, 0, 0, 220, 38, 38, 200])
// truck.test.ts
const cps = [{ mile: 0, eta: '2026-11-28T15:00:00Z' }, { mile: 50, eta: '2026-11-28T16:00:00Z' }, { mile: 80, eta: '2026-11-28T17:00:00Z' }]
const t = (iso: string) => Date.parse(iso)
expect(mileAtTime(cps, t('2026-11-28T15:30:00Z'))).toBe(25)
expect(mileAtTime(cps, t('2026-11-28T16:30:00Z'))).toBe(65)
expect(mileAtTime(cps, t('2026-11-28T14:59:00Z'))).toBe(0)        // before leaving: at the origin
expect(mileAtTime(cps, t('2026-11-28T17:00:01Z'))).toBeNull()     // arrived: no marker
```

- [ ] **Step 2: Run** `npm test`. Expected: fails on import.

- [ ] **Step 3: Build it.**
  - Ask for the heatmap as soon as the plan arrives, alongside the risk. A 404 is handled as it is for risk: the plan is created again once, silently.
  - When it arrives, paint all 49 pictures once (one pixel per square) and keep them. Show the current one as a MapLibre image layer stretched over `bounds` (corners in the order top-left, top-right, bottom-right, bottom-left), under the route lines, smooth blending on, fade time 0. Check the installed MapLibre version's documentation for how an image source's picture is replaced, and use that.
  - `ForecastSlider`: a range input from 0 to 48, step 1, usable with the keyboard. Label: `formatInZone(heatmap.hours[hour], plan.origin_time_zone)` and "(+6h)". It is disabled until the heatmap arrives. Moving it swaps the picture and moves the truck markers. It must make no request and must not flash.
  - A truck marker on each route at `pointAtMile(geometry, geometry_miles, mileAtTime(checkpoints, time))`; no marker once that route has arrived.
  - Low squares are a faint tint, so the corridor's extent shows; higher levels are stronger.

- [ ] **Step 4: Check the picture lines up** (spec 14, check 3). With a temporary `?debug=grid` switch, draw the outline of each kept square from `bounds`, `cols`, `rows` using the same Mercator spacing as the server, and confirm at zoom 5 and zoom 8 that every coloured pixel sits inside its outline. Save a screenshot to `docs/superpowers/notes/`. Remove the switch if it is more than a few lines.

- [ ] **Step 5: Verify.** `npm test` and `npm run build` pass. In the preview: the colours fade in after the routes, dragging the slider end to end is smooth, the network list shows no requests while dragging, and the truck markers move along their routes and vanish after arrival.

- [ ] **Step 6: Commit.** `feat: corridor weather picture, forecast slider and truck markers`.

---

### Task 13: Smoothness and states pass

**Files:**
- Modify: whatever the checks below show needs fixing in `frontend/src/`.

**Interfaces:**
- Consumes: the finished app. Produces no new interfaces.

- [ ] **Step 1: Check each item in the preview and fix what fails.**
  1. While the plan loads, the cards area shows placeholders, not an empty panel. While risk loads, the grey routes stay visible.
  2. Searching again while an earlier search is still loading never shows the earlier result.
  3. Every error (bad input, no route, weather busy, server down) shows one readable sentence and leaves the form usable. Stop the backend and confirm.
  4. A route with 350 checkpoints (a long trip at the smallest allowed spacing) still pans and zooms smoothly.
  5. At 375 pixels wide, the form, cards, map and slider are all reachable and nothing overflows sideways.
  6. Form fields have labels; the slider, cards and interval choices work from the keyboard and show focus.
  7. Credits are visible: the map's own credit, plus one line in the panel: "Routes by TomTom. Weather by Open-Meteo.com." (use the exact credit wording recorded in the TomTom notes).
  8. No errors or warnings in the browser console during a full search.

- [ ] **Step 2: Run** `npm test && npm run build` and `cd backend && .venv/bin/pytest -q`. Expected: all pass.

- [ ] **Step 3: Commit.** `fix: loading, error and small-screen states`.

---

### Task 14: Ship

Needs Arpit's go-ahead for the deploy, the public GitHub repo and the push.

**Files:**
- Create: `README.md`, `docs/loom-outline.md`
- Modify: `.env.example`, `docs/superpowers/notes/deploy.md`

- [ ] **Step 1: Deploy** with `scripts/deploy.sh` (from Task 2) after Arpit has stored the real TomTom key in the secret store. Leave at least half a working day between this step and the submission deadline, because this is the first time the app runs on Google Cloud.

- [ ] **Step 2: Check the live app** and record results in `docs/superpowers/notes/deploy.md`:
  1. Denver to Chicago and Los Angeles to New York both give routes, risk and weather colours. Note the time to routes and the time to risk.
  2. Weather requests succeed from the server (spec 14, check 4).
  3. Positions sent to Open-Meteo per new plan, from the server log, against the 600 a minute allowance.
  4. Two different new plans in the same minute: either both succeed or the second shows "The weather service is busy. Try again in a minute." and works a minute later.
  5. Tell Arpit the measured numbers, so he can decide on the paid weather plan (spec 14).

- [ ] **Step 3: Write `README.md`** in plain language: what it does with a screenshot and the live link; quick start for backend and frontend; the four endpoints with one example each; how each line of the brief is met (the table from spec section 1); the risk table and load rules as implemented; how the recommendation is made; every assumption from spec section 15, one line each; limits (arrival times ignore rest breaks, 10-mile spacing limit, square size, in-memory plans and what a larger setup would use); tests and how to run them; credits and licences for TomTom, Open-Meteo, OpenFreeMap and OpenStreetMap.

- [ ] **Step 4: Write `docs/loom-outline.md`**: a 5 to 10 minute walkthrough. Live demo (one normal trip, one with bad weather if the forecast offers one, the slider, 10/25/50), then the three requests, then `risk.py` and `ranking.py` with their tests, then the assumptions.

- [ ] **Step 5: Final run.** `cd backend && .venv/bin/pytest -q` and `cd frontend && npm test && npm run build`. Expected: all pass.

- [ ] **Step 6: Commit and publish.** `docs: README`. Then, with Arpit's go-ahead, create the public GitHub repo and push. Open the repo and the live link in a private browser window to confirm both load without signing in.
