# Weather-aware truck routing

A React + Django web app that helps a truck driver choose the safest of three routes. You enter where you start, where you are going, when you leave and how heavy the load is. The app finds three truck routes, checks the weather forecast at points along each route for the hour the truck will reach them, scores each point with the risk and load rules from the brief, and recommends one route. The map shows every route coloured by risk, a dot at each checkpoint, a summary label on each route, and a weather picture over the trip corridor that you can move through the 48 hours after departure with a slider. The page has a light and a dark theme: it follows your device until you use the switch at the top of the panel.

Live demo: https://spotter.arpit-singh.com (the same app is also at https://truck-weather-494647879892.us-central1.run.app)

## Quick start

You need Python 3.14, Node 22 and a TomTom API key (free at developer.tomtom.com). The weather service, Open-Meteo, needs no key.

**Backend** (Django, serves the API on port 8000). From the repository folder:

```bash
cd backend
python3.14 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt
cp ../.env.example .env          # then put your key after TOMTOM_API_KEY=
.venv/bin/python manage.py runserver
```

There is no database, so there are no migrations to run. Check it with `curl http://localhost:8000/api/health`, which answers `{"status":"ok"}`.

**Frontend** (React, in a second terminal):

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. The development server passes every `/api` request on to Django at port 8000, so both must be running.

**As one container.** The `Dockerfile` builds the React app, then puts it next to Django, so one server answers both the page and the API:

```bash
docker build -t truck-weather .
docker run --rm -p 8080:8080 \
  -e TOMTOM_API_KEY=your-key \
  -e DJANGO_SECRET_KEY=any-long-random-text \
  -e DJANGO_ALLOWED_HOSTS=localhost \
  truck-weather
```

Open http://localhost:8080. Inside the container Django runs with debug off, under gunicorn (a production web server) with one process and eight threads.

**How it is deployed.** `scripts/deploy.sh` sets the container up on Google Cloud Run: exactly one instance that is always running (so there is no slow first load), and a fixed outgoing internet address of its own (so no other customer's traffic counts against the weather service's free allowance, which is counted per address). The TomTom key and Django's secret key come from Google's secret store. Run as `DOMAIN=app.example.com scripts/deploy.sh`, it also points your own web address at the service and prints the DNS record to add. Read the comments at the top of the script before running it.

## The API

All requests and answers are JSON. Every error is `{"error": "<one plain sentence>"}` with a fitting status: 400 for bad input (including two places with no truck route between them), 404 for an unknown or expired plan, 429 for too many requests (300 a minute per visitor), 502 when TomTom or Open-Meteo fails, and 503 when an outside service's own limit is reached. That message names the service and which of its limits it was, for example "The free weather service this app uses (Open-Meteo) has reached its limit for this minute. Please try again in a minute."

A search makes three requests: first the plan (the routes), then the risk and the weather picture together. Address suggestions are a fourth request, made while typing. The plan is kept on the server for an hour under a `plan_id`, so the follow-up requests score exactly the routes that were drawn, and switching between 10, 25 and 50 miles does not ask TomTom again.

### `GET /api/places?q=denv`

Up to 5 US places for a partly typed address, from TomTom's search. Needs 3 to 100 letters. A real answer:

```json
[{"label": "Denver, CO", "lat": 39.738453, "lon": -104.984853},
 {"label": "Denver, NC", "lat": 35.531952, "lon": -81.030357},
 {"label": "Denville, NJ", "lat": 40.889066, "lon": -74.4786},
 ...]
```

### `POST /api/plans`

Finds up to three truck routes. `depart_at` is the clock time at the origin. `load_lb` is the cargo weight, 0 to 80,000. `truck_lb` is the weight of the empty truck and trailer, 0 to 80,000; it may be left out, and the server then uses 35,000.

```json
{"origin": {"lat": 39.738453, "lon": -104.984853},
 "destination": {"lat": 41.8781, "lon": -87.6298},
 "depart_at": "2026-11-27T03:15",
 "load_lb": 38000,
 "truck_lb": 35000}
```

Answer (trimmed; route values from the Denver to Chicago run, rounded):

```json
{"plan_id": "pT3x...",
 "depart_at": "2026-11-27T03:15:00-07:00",
 "origin_time_zone": "America/Denver",
 "allowed_intervals": [25, 50],
 "note": null,
 "routes": [{"id": "A", "distance_miles": 1008.0, "duration_seconds": 50760,
             "arrive_at": "2026-11-27T17:21:00-07:00",
             "geometry": [[-104.98485, 39.73845], ...],
             "geometry_miles": [0.0, 0.12, ...]},
            ...],
 "tomtom_credit": "<TomTom's copyright caption>",
 "empty_truck_lb": 35000,
 "truck_weight_lb": 73000,
 "truck_weight_capped": false}
```

- `geometry` is the route line as `[lon, lat]` pairs, thinned to one point about every 0.1 mile. `geometry_miles` is the mile reached at each point, so the browser can cut the line at any mile.
- `allowed_intervals` lists which of 10, 25 and 50 miles fit the checkpoint limit for this trip (see Limits). The browser greys out the rest.
- `note` is a sentence when fewer than three routes were found, otherwise `null`.
- `truck_weight_lb` is the whole truck's weight that TomTom was told: load plus empty truck, never more than 80,000 lb (the US legal limit). `truck_weight_capped` is `true` when that limit was applied. The risk rules never use this number; they use the load.

### `GET /api/plans/{plan_id}/risk?interval_miles=25`

Weather and risk at every checkpoint of every route, each route's summary, and the recommendation. Answer (trimmed; the checkpoint shown is Route C's at mile 100 from the same run, with its gusts, level and reason as they came back; its position, time and wind speed are illustrative):

```json
{"routes": [{"id": "C",
             "checkpoints": [...,
                             {"mile": 100.0, "lat": 41.0, "lon": -104.8,
                              "eta": "2026-11-27T04:45:00-07:00",
                              "wind_mph": 26.1, "gust_mph": 45.0,
                              "rain_in_hr": 0.0, "snow_in_hr": 0.0,
                              "level": "no_travel",
                              "reason": "Wind gusts 45 mph with a load over 30,000 lb"},
                             ...],
             "stretches": [...,
                           {"from_mile": 62.5, "to_mile": 87.5, "level": "high"},
                           {"from_mile": 87.5, "to_mile": 112.5, "level": "no_travel"},
                           ...],
             "miles_by_level": {"low": ..., "moderate": ..., "high": ..., "severe": 0.0, "no_travel": 25.0},
             "average_risk": ...,
             "rank": 3},
            ...],
 "recommended_route_id": "A",
 "travel_advised": true,
 "why": "Lowest average risk: 0.00 versus 0.11 on Route B."}
```

`stretches` says which miles of the route have which level, so the browser colours the line without knowing any rule.

### `GET /api/plans/{plan_id}/heatmap`

The weather picture: a grid of squares over the corridor and a risk level for each square for each of 49 hours (the departure hour and the 48 after it). Answer (trimmed; the grid size and bounds are from a Denver to Chicago run, the `cells` and `frames` values are illustrative):

```json
{"bounds": {"west": -106.66, "south": 38.04, "east": -86.80, "north": 45.18},
 "cols": 27, "rows": 13,
 "cells": [5, 6, 7, ...],
 "hours": ["2026-11-27T03:00:00-07:00", ...],
 "frames": ["0000100...", ...]}
```

`cells` lists which squares of the `cols` by `rows` grid are inside the corridor (179 here). Each string in `frames` is one hour, with one digit per listed square: 0 Low, 1 Moderate, 2 High, 3 Severe, 4 No Travel.

## How each line of the brief is met

| The brief says | How the app does it |
|---|---|
| User enters origin and destination, departure date/time, load weight | From, To, Leave and Load. From and To suggest US places as you type; a place counts only once picked from the list. The "Leave" time is clock time at the origin, and the panel says so under the box. One extra box, "Empty truck and trailer", starts at 35,000 lb; under it the panel shows the whole truck's weight, which is what the route service is told (see assumption 8). |
| Generate 3 route options using a routing API | One TomTom truck-route request for the best route plus 2 alternatives, sent with the truck's weight and departure time. If fewer than 3 come back, the server asks for a route through a detour point on each side (see Assumptions). If there are still fewer, the app shows what it has and says so. |
| Sample weather every 10 / 25 / 50 miles, using the truck's estimated arrival time at each checkpoint | You pick 10, 25 or 50 miles (25 to start). A checkpoint sits at the start, every interval, and the end. Each has its own arrival time, read from TomTom's running driving-time totals along the route. The forecast is looked up at that checkpoint's own position, for the hour nearest that arrival time. |
| Calculate weather risk using the provided risk/load rules | The brief's table and three load rules, in one place on the server (`backend/trips/services/risk.py`), with a test on each side of every boundary. |
| Recommend the best route, balancing weather risk and travel time | The brief's four preferences in the brief's order, with fewest No Travel miles put in front (`backend/trips/services/ranking.py`). The recommended card says why in one sentence. |
| Show all routes, checkpoints, risk levels, ETAs, and route summaries on a map | Three lines, each stretch coloured by its risk level. A dot at every checkpoint on every route; clicking one shows its arrival time, wind, gusts, rain, snow, level and the reason. A label on each line with its driving time, miles and a dot in the colour of its worst level. Cards in the side panel with the same summary and the numbers behind the ranking. Clicking a card or label selects that route; the other routes and their dots are faded. |
| Show a weather heatmap along the trip corridor with a 0–48 hour forecast slider | A grid of squares within about 40 miles of the routes, each coloured by the same risk rules for each of 49 hours. The browser paints all 49 pictures once; the slider swaps them and moves a truck marker along each route to where it would be at that hour. |

## Risk rules as implemented

Each checkpoint (and each weather square) gets a level from 0 to 4. Wind uses the higher of wind speed and wind gusts. The level is the worst of the wind, rain and snow levels, and the reason names the one that decided it.

| Level | Number | Wind (mph) | Rain (in/hr) | Snow (in/hr) |
|---|---|---|---|---|
| Low | 0 | under 25 | under 0.10 | under 0.5 |
| Moderate | 1 | 25 to under 35 | 0.10 to under 0.25 | 0.5 to under 1.0 |
| High | 2 | 35 to under 45 | 0.25 to under 0.50 | 1.0 to under 2.0 |
| Severe | 3 | 45 to under 55 | 0.50 to 1.00 | 2.0 to 3.0 |
| No Travel | 4 | 55 and over | over 1.00 | over 3.0 |

**Boundaries.** The brief's table has gaps (is 34.5 mph Moderate or High?) and overlaps (0.25 in/hr appears in two levels). The rule used: a value exactly on a boundary goes to the higher level, so 35 mph is High and 0.25 in/hr is High. The one exception is where the brief says "over" for No Travel: 1.00 in/hr of rain and 3.0 in/hr of snow are still Severe, and anything above them is No Travel.

**Load rules**, applied to the wind level, using the cargo weight:

- 55 mph and over: No Travel for any load (already in the table).
- 45 to under 55 mph with a load over 30,000 lb: No Travel.
- 35 to under 45 mph with a load over 40,000 lb: Severe.

"Over" is strict: exactly 30,000 lb or 40,000 lb does not trigger the rule. When a load rule raises the level, the reason says so, for example "Wind gusts 45 mph with a load over 30,000 lb".

**The numbers used.** Wind and gusts are the forecast for the hour nearest the arrival time. Rain is Open-Meteo's `rain` plus `showers`, and snow is its `snowfall`; each is the total for the hour ending at that forecast hour, which is the "per hour" the table asks about. The reason and the checkpoint box print the exact number that was classified ("Wind gusts 43.2 mph"), never a rounded one, so the text always agrees with the level. If any value is missing from the forecast, the request fails with a clear message; a missing forecast is never shown as Low.

## How the recommendation is made

Each checkpoint stands for the road halfway back to the previous checkpoint and halfway on to the next one; the first starts at mile 0 and the last ends at the route's end. So at 25-mile spacing one Severe checkpoint counts as 25 Severe miles. Average risk is the level numbers (0 to 4) averaged over the route, weighted by those miles.

The three routes are then sorted by, in order:

1. Fewest No Travel miles
2. Fewest Severe miles
3. Fewest High miles
4. Lowest average risk
5. Shortest driving time

Items 2 to 5 are the brief's list in the brief's order. Item 1 is added because the brief defines a No Travel level but leaves it out of the ranking, and a route you should not drive must not win on a technicality. Miles are compared to one decimal place and average risk to two decimals, so tiny rounding differences can't decide the ranking. If even the top route has No Travel miles, a "Travel not advised at this departure time" banner appears above the cards; the ranking is still shown. The "why" sentence names the first rule that separated the winner from the runner-up.

**A real example.** Denver, CO to Chicago, IL, leaving 3:15 AM Denver time on 27 Nov 2026, load 38,000 lb, 25-mile spacing:

| Route | Distance | Driving time | Weather | Rank |
|---|---|---|---|---|
| A | 1,008 mi | 14h 6m | Every checkpoint Low | 1 |
| B | 1,173 mi | 16h 20m | 125 Moderate miles, average risk 0.11 | 2 |
| C | 1,340 mi | 18h 50m | Gusts of 43.2 mph at mile 75 (High). Gusts of 45 mph at mile 100, which with a load over 30,000 lb is No Travel: 25 No Travel miles | 3 |

Route C ranks last on the first rule. A and B tie on No Travel, Severe and High miles (all zero), so average risk decides: "Lowest average risk: 0.00 versus 0.11 on Route B."

**An honest consequence of following the brief's order.** Average risk is compared before driving time, so a slower route can win on a small difference in average risk. In one real run a 16h 46m route with average risk 0.10 was recommended over a 13h 57m route with 0.12. That is what the brief's list says to do, so the app does it, and each card shows its numbers ("Severe 0 mi · High 0 mi · Average risk 0.10") so the driver can see how close the call was.

## Assumptions

Where the brief is silent or can be read two ways, this is what the app does:

1. The checkpoint spacing (10, 25 or 50 miles) is chosen by the user; it starts at 25.
2. Wind uses the higher of wind speed and gusts.
3. No Travel miles rank ahead of Severe miles, and the app says "Travel not advised at this departure time" when the best route has any.
4. A value on a boundary goes to the higher level, except where the brief says "over" for No Travel.
5. Each checkpoint stands for the road halfway to its neighbours.
6. Miles are compared and shown to one decimal place, average risk to two.
7. When wind, snow and rain give the same level, the reason names wind first, then snow, then rain.
8. "Load weight" means the cargo, not the whole truck. An empty tractor and trailer weigh about 35,000 lb, so a 30,000 lb rule on the whole truck would apply to every truck. The risk rules use the cargo as typed. TomTom, though, asks for the whole vehicle's weight, so it can pick roads a truck that heavy may use. It is sent the load plus the empty truck's weight, never more than 80,000 lb (the US legal limit). The empty truck's weight starts at 35,000 lb and can be changed in the "Empty truck and trailer" box. The panel shows the result under the boxes: "Whole truck: 73,000 lb (load plus empty truck)." or, when the limit applies, "Whole truck: 80,000 lb, the US legal limit." A small "i" beside that line says why the whole truck's weight is there and that the risk rules use the load only.
9. The load can be 0 (an empty trailer) to 80,000 lb.
10. The "Leave" time is clock time at the origin, whoever is looking and wherever they are. The origin's time zone comes from Open-Meteo, and every time the app shows is in that zone, labelled (for example "MST").
11. The "Leave" box starts at the next whole hour on the US Eastern clock. Eastern is the mainland US clock furthest ahead, so this time has not passed yet at any US origin. The panel says both things under the box: "Clock time at the origin. Starts at the next full hour on the US Eastern clock."
12. A departure up to one hour in the past is accepted. TomTom is then asked about "now", while the arrival times still count from the typed departure. Departures more than 13 days ahead are refused, so a long trip still fits inside the 16-day forecast.
13. Trips where a route needs more than 72 hours of driving are refused as too long to forecast.
14. Rest breaks are not modelled: arrival times assume continuous driving. The panel says so under the cards.
15. A checkpoint's weather is the forecast hour nearest its arrival time (half past goes to the next hour). Rain and snow are that hour's totals.
16. If TomTom gives fewer than three routes, the server asks for a route through a point beside the trip's midpoint, pushed sideways by 15% of the straight-line distance from start to end, once to each side. The road only has to pass within 15 km of that point, so the truck is not sent to a stop there. A detour route is dropped if 90% or more of it runs within 3 miles of a route already found.
17. The route summaries are on the map itself as labels on the lines, not only in the side panel.
18. Checkpoint dots are shown for all routes; the routes that are not selected, and their dots, are faded. The recommended route is selected to start with.
19. The reason and the checkpoint box show the exact forecast number that was scored, never a rounded one, so the text always agrees with the level.
20. Each route card shows the numbers behind the ranking: "Severe X mi · High Y mi · Average risk Z", with "No Travel N mi" in front when there are any.
21. The slider counts hours from the departure hour, not from now, because the trip is what the driver cares about. A truck marker on each route moves with it and disappears once that route has arrived.
22. The weather picture shows the combined risk level for the loaded truck (the load rules apply to it too), not raw wind or rain.
23. Three routes needing more than 380 checkpoints in total are refused at that spacing with a plain message, because the free weather service counts every position (see Limits).
24. The server keeps each plan in memory for one hour. If a plan has expired, the browser quietly asks for it again once.
25. Address suggestions are limited to the US, start after 3 letters and 300 ms without typing, and are remembered by the server for a day, to save lookups. The browser also keeps them in memory until the page is reloaded.
26. The credit line in the panel uses TomTom's own copyright caption, from TomTom's copyright service, asked for once per server start.
27. The light and dark themes change colours only. The five risk colours stay green, yellow, orange, red and purple in both, slightly adjusted so they read on each map background. Changing the theme asks the server for nothing.
28. Services: TomTom for routes and address suggestions, Open-Meteo for weather, OpenFreeMap for the map background (its light and dark styles). Hosting: Google Cloud Run, one always-on instance with its own outgoing address, one container for both halves.

## Limits

- **Arrival times ignore rest breaks.** A real driver must stop under hours-of-service rules, so on any trip longer than about 8 hours of driving the later checkpoints are reached later than shown, and their weather may differ.
- **The free weather allowance.** Open-Meteo's free plan allows 600 positions a minute, 5,000 an hour and 10,000 a day, and counts every position in a request as one call. So one trip may use at most 380 checkpoints across its three routes and at most 200 weather squares; even the largest trip then fits inside one minute. Both caps are settings in `backend/config/settings.py` (`MAX_CHECKPOINTS`, `MAX_GRID_CELLS`). A position already looked up for the same time window is kept for an hour and never asked for twice, and a checkpoint shared by two routes is asked for once. Two large new trips in the same minute can still use up the minute's allowance, and about 30 new trips of Denver to Chicago size use up the day's. The app then says whose limit it is and when to come back: "The free weather service this app uses (Open-Meteo) has reached its limit for this minute. Please try again in a minute.", or "... has reached its limit for this hour. Please try again in an hour.", or "... has reached its limit for today. Please try again tomorrow." Open-Meteo's paid plan would lift these limits.
- **The 10-mile spacing.** 10 miles works when the three routes together need no more than 380 checkpoints, roughly three routes of about 1,200 miles each. Otherwise the 10-mile choice is greyed out with a short note. 50 miles works on any US trip. 25 miles works when the routes are up to about 3,100 miles each, which covers Los Angeles to New York (measured about 2,800 to 3,000 miles per route). Only the very longest mainland trips pass the limit, and then the app starts at 50 miles.
- **Weather square size.** Squares start about 10 miles wide and grow by a quarter at a time until there are at most 200. On Denver to Chicago, where the three routes spread from Kansas to Minnesota, they came out about 38 miles wide. Each square shows the weather at its centre. (Checkpoints are not affected: they use their own position.)
- **Plans live in the server's memory for an hour.** The server runs as one process, and Cloud Run is set to exactly one instance, so every request finds the plan. A restart forgets the plans, and the browser then asks for the plan again. A larger setup with several servers would keep plans and weather answers in a shared store such as Redis.
- **TomTom's free plan** allows a limited number of route and search requests a month, and its licence is for evaluation. The server allows 300 requests a minute per visitor, which normal use never reaches, to stop a runaway script from using up both free allowances.
- Coverage is the US. Units are miles, mph, inches and pounds.

## Performance

Measured on a laptop, Denver to Chicago:

| Step | Time |
|---|---|
| Routes (`POST /api/plans`, mostly waiting for TomTom) | about 4 to 5 seconds |
| Risk for all three routes (`/risk`) | about half a second |
| Weather picture (`/heatmap`) | about 1.3 seconds |
| Moving the slider | no request at all |

The slider is instant because the server sends all 49 hours at once, as one digit per square per hour (a small answer: 11 KB for 179 squares), and the browser paints one tiny picture per hour as soon as the answer arrives. Moving the slider only swaps which picture is stretched over the map and moves the truck markers; nothing is asked for or worked out again. Switching between 10, 25 and 50 miles asks only for the risk again, and a spacing already seen is answered from the browser's memory.

The container image is about 190 MB. The page's main script is about 380 KB when compressed, as the server sends it.

## Tests

```bash
cd backend && .venv/bin/pytest -q        # 188 tests
cd frontend && npm test                  # 24 tests
cd frontend && npm run build             # type-checks, then builds
```

No test talks to TomTom or Open-Meteo; their answers are replaced with canned ones.

The backend tests cover:
- Risk: values on and either side of every boundary for wind, rain and snow, both load rules at exactly 30,000 / 40,000 lb and one pound over, and the reason text.
- Ranking: each rule deciding in turn, ties within a tenth of a mile falling through to driving time, the "why" sentences, and the halfway rule for miles per level.
- Checkpoints: placement at the start, every interval and the end; a route shorter than one interval; an exact multiple; arrival times across a clock change.
- Weather: one request for all positions, rain plus showers, the nearest hour, a missing value being an error and never Low, nothing fetched twice, and the service's minute, hour and day limits each getting their own sentence.
- TomTom: reading routes and running totals, the detour fallback, dropping detours that repeat a route, no route found, suggestions, and the copyright caption.
- Plans: the departure window, the empty-truck weight (left out, changed, out of range) and the 80,000 lb cap, the checkpoint limit, unknown (or expired) plans. Two plans that differ only in the empty truck's weight get the same risk levels and ranking.
- The weather grid and pictures: only squares near the routes are kept, squares grow to fit the cap, and the load rules reach the picture.
- Every endpoint end to end, including each error and its status, and a request for a host name the server does not serve being refused.

The frontend tests cover the small pure helpers: painting an hour's picture, the truck's position at an hour, cutting a line at a mile, the default departure time, the number formats, the whole-truck sentence, which theme to start in, and the request client's error handling.

## Project layout

```
backend/
  config/settings.py     settings, including the caps and the plan lifetime
  trips/views.py         the four endpoints (plus a health check)
  trips/serializers.py   input checks, each failure one plain sentence
  trips/services/
    tomtom.py            routes, detours, address suggestions, credit line (the only TomTom code)
    weather.py           forecast lookups and the time-zone lookup (the only Open-Meteo code)
    outside.py           the one place that makes network calls, with time limits
    plans.py             create a plan, keep it for an hour, look it up
    checkpoints.py       place checkpoints and work out arrival times
    risk.py              the risk table and load rules
    ranking.py           miles per level, average risk, ranking and the "why" sentence
    assessment.py        the /risk answer: checkpoints, weather, risk and ranking together
    grid.py              the grid of squares over the corridor
    heatmap.py           the /heatmap answer: 49 hourly frames
  trips/tests/           backend tests
frontend/
  src/App.tsx            the page: side panel, map, slider
  src/hooks/             useTrip (the three requests and what is selected), useTheme (light or dark)
  src/components/        form, place input, spacing picker, route cards, slider, legend, theme switch
  src/map/               map drawing: routes, checkpoints, labels, trucks, weather picture
  src/lib/               small pure helpers, with their tests
Dockerfile               builds the React app, then serves it and the API from Django
scripts/deploy.sh        sets up Google Cloud Run (one instance, fixed outgoing address)
.env.example             the settings to copy into backend/.env
```

Adding `?debug=grid` to the page address draws the outline of every weather square on the map. That is how the weather picture was checked to line up with the map.

## Credits and licences

- **TomTom** (Routing and Search APIs): truck routes and address suggestions. The panel shows TomTom's own copyright caption. TomTom's free licence is for evaluation, and this project is an evaluation build.
- **Open-Meteo**: weather forecasts and the time-zone lookup. Free for non-commercial use; data under CC BY 4.0. Credit: "Weather data by Open-Meteo.com".
- **OpenFreeMap**, **OpenMapTiles** and **OpenStreetMap**: the map background. OpenStreetMap data is under the ODbL. The map shows their credit line.
- **MapLibre GL JS** (BSD 3-Clause): draws the map, the route lines, the dots and the weather picture.

Main libraries:
- Backend: Django (web framework), Django REST Framework (the JSON API and input checks), requests (calls to TomTom and Open-Meteo), gunicorn (production web server), WhiteNoise (serves the built React app from Django), tzdata (time-zone data).
- Frontend: React (the page), TypeScript (types), Vite (development server and build), Tailwind CSS (styling), TanStack Query (requests, loading states and keeping answers), MapLibre GL JS (the map), Vitest (tests).
