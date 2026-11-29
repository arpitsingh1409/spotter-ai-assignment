# Weather-aware truck routing

A React + Django app that helps a truck driver pick the safest of three routes. Enter an origin, a destination, a departure time and a load weight. The app finds three truck routes, checks the forecast along each one for the hour the truck will be there, scores every stretch with the brief's risk and load rules, and recommends a route. The map shows the routes coloured by risk, a dot at every checkpoint, and a weather picture of the corridor with a 0 to 48 hour slider.

**Live demo:** https://spotter.arpit-singh.com (also at https://truck-weather-494647879892.us-central1.run.app)

**Assumptions and limitations:** [ASSUMPTIONS.md](ASSUMPTIONS.md)

## Outside services

| Service | Used for | Free plan limits | How the app stays inside them |
|---|---|---|---|
| **TomTom Routing API** | Three truck routes per trip, for the truck's weight and departure time, with the driving time to every point | 20,000 requests a month, 5 a second. Evaluation use. | One request per trip (two more only when fewer than three routes come back). Routes are kept for an hour, so changing the spacing asks TomTom nothing. |
| **TomTom Search API** | Place suggestions while typing | 2,500 requests a month, 5 a second | Starts after 3 letters and a 300 ms pause. Answers are kept for a day. |
| **Open-Meteo Forecast API** | Hourly wind, gusts, rain and snow at every checkpoint and weather square, and the origin's time zone | 600 calls a minute, 5,000 an hour, 10,000 a day, one call per position. Non-commercial use. | A trip uses at most 380 checkpoints and 200 squares, so the largest trip fits in one minute's allowance. A position already looked up is kept for an hour. |
| **OpenFreeMap** | The map background, light and dark | No key and no request limit | Nothing needed |

Limits are as each service publishes them (November 2026). When one is reached, the app says whose limit it is and when to come back, for example: "The free weather service this app uses (Open-Meteo) has reached its limit for this minute. Please try again in a minute."

## How it works

```
Browser (React + MapLibre)          Server (Django)                Outside
  POST /api/plans             ──►   three truck routes       ──►   TomTom
  GET  /api/plans/{id}/risk   ──►   checkpoints, risk, rank  ──►   Open-Meteo
  GET  /api/plans/{id}/heatmap──►   corridor grid, 49 hours  ──►   Open-Meteo
```

1. **Routes.** One TomTom request returns the best truck route and two alternatives. The server keeps them in memory for an hour under a plan id, so the next two requests score exactly the routes that were drawn.
2. **Risk.** A checkpoint is placed at the start, every 10, 25 or 50 miles, and the end. Each one's arrival time comes from TomTom's running driving time. One Open-Meteo request fetches the forecast for all checkpoints, and each is scored for the hour nearest its arrival. The routes are then ranked.
3. **Weather picture.** A grid of squares covers the land within about 40 miles of the routes. Each square is scored for 49 hours: the departure hour and the 48 after it. The browser paints all 49 pictures once, so moving the slider asks the server for nothing.

`GET /api/places?q=` returns place suggestions. Every error is `{"error": "<one plain sentence>"}` with a fitting status code.

## Risk rules and ranking

Each checkpoint gets the worst of its wind, rain and snow levels. Wind is the higher of wind speed and gusts.

| Level | Wind (mph) | Rain (in/hr) | Snow (in/hr) |
|---|---|---|---|
| Low | under 25 | under 0.10 | under 0.5 |
| Moderate | 25 to under 35 | 0.10 to under 0.25 | 0.5 to under 1.0 |
| High | 35 to under 45 | 0.25 to under 0.50 | 1.0 to under 2.0 |
| Severe | 45 to under 55 | 0.50 to 1.00 | 2.0 to 3.0 |
| No Travel | 55 and over | over 1.00 | over 3.0 |

**Load rules**, on the wind level: 45 to under 55 mph with a load over 30,000 lb is No Travel, and 35 to under 45 mph with a load over 40,000 lb is Severe.

**Ranking**, in order: fewest No Travel miles, fewest Severe miles, fewest High miles, lowest average risk, shortest driving time. The recommended card says which rule decided it.

**Two ranking modes.** *Strict*, the default, follows that order exactly, so a slower route can win on a tiny difference in average risk. *Relaxed* counts average risks within 0.10 of the calmest route as equal, and the fastest of those wins. No Travel, Severe and High miles are never relaxed. The server sends both rankings in one answer, so the switch is instant.

The rules live in `backend/trips/services/risk.py` and `ranking.py`, with a test on each side of every boundary.

## Tech

| Part | Built with | What it does here |
|---|---|---|
| API | Django, Django REST Framework | Four endpoints. Checks every input and answers each failure with one plain sentence. |
| Storage | No database, Django's in-memory cache | Plans and weather answers only need to live for an hour. |
| Page | React, TypeScript, Vite | The form with its calendar, the route cards and the slider. |
| Map | MapLibre GL JS | Draws the routes, checkpoint dots, labels, truck markers and the weather picture. |
| Requests | TanStack Query | Loading and error states. A spacing already seen is answered from memory. |
| Styling | Tailwind CSS | Light and dark themes from one set of colour variables. |
| Tests | pytest, Vitest | 199 backend and 32 frontend tests. None calls an outside service. |
| Hosting | Docker, Google Cloud Run | One container serves the page and the API. One always-on instance with its own outgoing address, so the weather allowance is not shared. |

**Speed**, measured on Denver to Chicago: routes in 4 to 5 seconds (waiting for TomTom), risk in about half a second, the weather picture in about 1.3 seconds, and the slider with no request at all.

## Run it

You need Python 3.14, Node 22 and a free TomTom key from developer.tomtom.com. Open-Meteo needs no key.

```bash
cd backend
python3.14 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt
cp ../.env.example .env          # then put your key after TOMTOM_API_KEY=
.venv/bin/python manage.py runserver
```

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. There is no database, so there is nothing to migrate.

**As one container:**

```bash
docker build -t truck-weather .
docker run --rm -p 8080:8080 \
  -e TOMTOM_API_KEY=your-key \
  -e DJANGO_SECRET_KEY=any-long-random-text \
  -e DJANGO_ALLOWED_HOSTS=localhost \
  truck-weather
```

**Tests:**

```bash
cd backend && .venv/bin/pytest -q
cd frontend && npm test
cd frontend && npm run build     # type-checks, then builds
```

**Deploy:** `scripts/deploy.sh` sets up Google Cloud Run. Read the comments at its top first.

## Layout

```
backend/
  config/settings.py     settings, including the limits
  trips/views.py         the endpoints
  trips/serializers.py   input checks
  trips/services/
    tomtom.py            routes and place suggestions (the only TomTom code)
    weather.py           forecasts and the time zone (the only Open-Meteo code)
    checkpoints.py       where checkpoints go and when the truck reaches them
    risk.py              the risk table and load rules
    ranking.py           miles per level, average risk, ranking
    assessment.py        the /risk answer
    grid.py, heatmap.py  the weather picture
  trips/tests/
frontend/src/
  App.tsx                the page
  hooks/                 the three requests, the theme
  components/            form, route cards, slider, legend
  map/                   routes, checkpoints, labels, trucks, weather picture
  lib/                   small pure helpers, with their tests
Dockerfile               builds the page, then serves it and the API from Django
scripts/deploy.sh        Google Cloud Run setup
```

## Credits

Routes and place suggestions by TomTom. Weather data by [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0). Map background by OpenFreeMap, OpenMapTiles and OpenStreetMap (ODbL). The map is drawn with MapLibre GL JS.
