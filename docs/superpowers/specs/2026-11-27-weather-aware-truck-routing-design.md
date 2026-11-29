# Weather-Aware Truck Routing: Design

Date: 2026-11-27. Status: approved by Arpit on 2026-11-27.

## 1. Why this exists

This is the take-home for Spotter AI's Full Stack Developer role. The brief asks for a React + Django web app that helps a truck driver pick the safest route given weather, load weight and travel time.

How it is scored:

| Weight | What |
|---|---|
| 40% | Routes, weather, risk and recommendation logic |
| 40% | UI, map and heatmap smoothness and performance |
| 15% | Code quality |
| 5% | Documentation and walkthrough |

The brief also says: "Prioritize correctness and clarity over extra features." Arpit must explain the code in a 5–10 minute Loom and possibly an interview, so every part has to be simple enough to explain in plain words.

Time budget: 16 work hours inside a 4-day window. It must ship on time.

Arpit's rule (2026-11-27): follow the brief to the letter. Quality, clarity and correctness come before anything extra. Where the brief is silent, the gap is filled in the plainest way and listed in section 15.

### The brief, line by line

| The brief says | How the app does it | Section |
|---|---|---|
| User enters origin and destination, departure date/time, load weight | Four inputs, with address suggestions | 2, 7 |
| Generate 3 route options using a routing API | One TomTom truck-route request for the best route plus 2 alternatives; a detour fallback if fewer come back | 8.1 |
| Sample weather every 10 / 25 / 50 miles, using the truck's estimated arrival time at each checkpoint | A checkpoint every 10, 25 or 50 miles (the user picks). Each has its own arrival time. Weather is looked up at that checkpoint's own spot for that hour | 8.2, 8.3 |
| Calculate weather risk using the provided risk/load rules | The brief's table and three load rules, exactly as written | 8.4 |
| Recommend the best route, balancing weather risk and travel time | The brief's four preferences, in the brief's order | 8.6 |
| Show all routes, checkpoints, risk levels, ETAs, and route summaries on a map | Three lines coloured by risk, a dot per checkpoint with its ETA and level, and a summary label on each line | 2, 10 |
| Show a weather heatmap along the trip corridor with a 0–48 hour forecast slider | Weather colours over the corridor, one picture per hour, slider from 0 to 48 | 9 |

## 2. What the user sees

```
+----------------------+---------------------------------------------------+
| From  [Denver, CO  ] |                                                   |
| To    [Chicago, IL ] |        MAP                                        |
| Leave [Nov 28 08:00] |        - 3 route lines, each stretch coloured     |
| Load  [38,000 lb   ] |          by its risk level                        |
| Check every (10)(25)(50) mi   - a dot at every checkpoint (click = ETA,  |
| [ Find safest route ]|          wind, rain, snow, risk and the reason)   |
|----------------------|        - soft weather colours over the corridor   |
| * Route A  RECOMMENDED        - a truck marker on each route showing     |
|   1,004 mi  15h 10m  |          where the truck is at the slider's hour  |
|   [risk bar by miles]|                                                   |
|   Why: 0 severe miles|                         [legend: Low ... No Travel]|
| - Route B            |---------------------------------------------------|
| - Route C            | Forecast  0h ====O================== 48h          |
|                      |           Sat Nov 28, 2:00 PM Denver time (+6h)   |
+----------------------+---------------------------------------------------+
```

After pressing the button:
1. The three route lines appear (grey) with distance and driving time.
2. A few seconds later all three colour in by risk, checkpoints appear, and one route gets the "Recommended" badge with a one-line reason.
3. Right after that the weather colours fade in over the corridor and the slider becomes active.

Each route line also carries a small label on the map (route name, driving time, miles, worst risk level), so the route summaries are on the map itself as the brief asks, not only in the side panel. Clicking a line or its card selects that route.

Switching between 10, 25 and 50 miles re-scores without asking for routes again. Only weather for checkpoints not seen before is fetched.

## 3. Goals, non-goals, anti-goals

**Goals**
- Every requirement in the brief, done correctly.
- Risk and ranking rules in one place on the server, covered by tests.
- A map and slider that feel instant once loaded.
- A hosted link that responds quickly whenever a reviewer opens it.
- A README that states every assumption.

**Non-goals** (deliberately left out)
- Logins, saved trips, a database.
- Driver rest breaks (hours-of-service rules). Arrival times assume continuous driving. The README and the UI say so.
- Suggesting a better departure time.
- Separate map layers for wind, rain and snow. The weather colours show the combined risk level.
- Units other than miles, mph, inches and pounds. Coverage is the US.

**Anti-goals** (would make this a failure even if it "works")
- The demo stalls or errors when a reviewer opens it (cold start, used-up free quota).
- A checkpoint shown as "Low" when there was no forecast for it.
- Risk rules written twice (once in Python, once in TypeScript).
- Code Arpit cannot explain.

## 4. Constraints

- React and Django are required by the brief.
- Free services only, plus the $300 Google Cloud credit for hosting.
- TomTom free plan: 20,000 routing calls a month, 5 requests a second.
- Open-Meteo free plan: 10,000 calls a day, 5,000 an hour, 600 a minute, counted per server address. Forecasts reach 16 days ahead. Non-commercial use, credit line required.
- **Measured on 2026-11-27: Open-Meteo counts every position in a request as one call.** Two requests of 400 positions each went through; a third in the same minute was refused. One request of 400 positions and 72 hours took 2 seconds and returned 1.2 MB. So the whole app must stay well under 600 positions a minute and 10,000 a day. This shapes sections 7, 8.3 and 9.
- This project is designed from scratch. Nothing is taken from Arpit's earlier Spotter assignment: no code, layout, data files or conventions. Do not read that project for patterns.

## 5. Approaches considered

### How a trip request flows
| Option | Trade-off |
|---|---|
| One big request | Simplest, but the user watches a spinner until the slowest part (the weather download) is done. |
| Live streaming (SSE) | Results trickle in, but TomTom returns all three routes in one answer, so the gain is about a second for a lot of extra machinery. |
| **Three ordinary requests in a row (picked)** | Routes draw first, then risk, then the weather colours. Each request is simple to test and explain. |

Arpit picked the third option on 2026-11-27.

### How the weather colours are drawn
| Option | Trade-off |
|---|---|
| The map library's built-in blur layer | Least code, but colours are smeared and only approximate. |
| **One pre-drawn picture per forecast hour (picked)** | Exact risk colours, instant slider. More code. |

Arpit picked the second option on 2026-11-27 ("focus on quality").

### Where checkpoint weather comes from
| Option | Trade-off |
|---|---|
| **Ask the weather service for each checkpoint's own spot (picked)** | Exactly what the brief asks. It costs one lookup per checkpoint, so three very long routes at 10-mile spacing go over the free per-minute limit. In that case the app says so plainly and offers 25 or 50 miles. |
| One shared weather grid over the corridor | Cheaper, but a checkpoint would get the weather of a grid square up to about 35 miles wide instead of its own spot. Rejected: not faithful to the brief. |

Picked because of Arpit's rule to follow the brief to the letter.

### Which route calculator
| Option | Why not / why |
|---|---|
| OSRM public server | Car routes only, no truck or weight, no promise of 3 options on long trips, one request a second, no uptime promise. Risky for a hosted truck app. |
| OpenRouteService | Only gives alternative routes on trips up to 100 km. |
| Mapbox | No truck routes. |
| HERE | Works, but appears to need a credit card and has a smaller free allowance. |
| **TomTom (picked, Claude's call)** | Truck mode, takes vehicle weight, up to 5 alternatives, no distance cap, no card. |

### Where it is hosted
Google Cloud Run, one service that serves both the Django API and the built React app (Claude's call). AWS would work but needs more setup for the same result.

## 6. Services the app relies on

| Job | Service | Used by | Key needed |
|---|---|---|---|
| Truck routes | TomTom Routing | Django | Yes, kept on the server |
| Address suggestions | TomTom Search | Django (the browser asks Django) | Same key |
| Weather forecast | Open-Meteo | Django | No |
| Map background | MapLibre (drawing tool) + OpenFreeMap (map data) | Browser only | No |

## 7. The requests

All are plain JSON over HTTPS.

Creating a plan stores the three routes on the server, in memory, for one hour under a `plan_id`. The two follow-up requests name that plan. This is done for three reasons:
- Risk is always scored on exactly the routes that were drawn.
- Switching between 10, 25 and 50 miles re-scores without asking TomTom again.
- Weather already fetched for a plan is reused, never fetched twice.

If a plan has expired or is unknown, the server answers 404 and the browser quietly creates the plan again.

### 7.1 `GET /api/places?q=denv`
Returns up to 5 suggestions: `[{ "label": "Denver, CO", "lat": 39.74, "lon": -104.99 }]`. The browser waits 300 ms after the last keystroke and needs at least 3 characters.

TomTom has separate free allowances for address lookups: 20,000 a month for geocoding, 10,000 for suggestions, 2,500 for its older search. The builder uses the one with the largest allowance that supports search-as-you-type and limits it to the US. Suggestions are not kept on the server, because TomTom's terms (clause 11.4) do not allow storing its answers there. The probe showed only TomTom's Fuzzy Search gives usable type-ahead ("denv" gives Denver), so that is the one used.

### 7.2 `POST /api/plans` (get the routes)
Request:
```json
{ "origin": {"lat": 39.74, "lon": -104.99},
  "destination": {"lat": 41.88, "lon": -87.63},
  "depart_at": "2026-11-28T08:00",
  "load_lb": 38000 }
```
`depart_at` is the clock time **at the origin** (8:00 AM in Denver), whoever is looking and wherever they are.

Response: up to 3 routes, no weather yet.
```json
{ "plan_id": "k3f9...",
  "depart_at": "2026-11-28T08:00:00-07:00",
  "origin_time_zone": "America/Denver",
  "allowed_intervals": [10, 25, 50],
  "note": null,
  "routes": [ {
    "id": "A",
    "distance_miles": 1004.2,
    "duration_seconds": 54600,
    "arrive_at": "2026-11-28T23:10:00-07:00",
    "geometry": [[-104.99, 39.74], "..."],
    "geometry_miles": [0, 0.1, "..."]
} ] }
```
- The line sent to the browser is thinned so that even a cross-country route is a few thousand points, not tens of thousands.
- `geometry_miles` gives the miles driven at each point of the line, so the browser can cut the line at any mile without knowing any rule.
- `allowed_intervals` lists which of 10, 25 and 50 fit the checkpoint limit for this trip. The server decides; the browser only greys out the rest.
- `note` is a sentence to show when fewer than 3 routes were found, otherwise null.
- The answer also carries `tomtom_credit`, TomTom's own copyright line (from its Copyright API, asked for once per server start). The panel shows it in the credits: "Routes by TomTom. Weather data by Open-Meteo.com." followed by that line.

### 7.3 `GET /api/plans/{plan_id}/risk?interval_miles=25`
For each route: every checkpoint with its weather and risk, the route summary, and the recommendation.
```json
{ "routes": [ {
    "id": "A",
    "checkpoints": [ {
      "mile": 25, "lat": 39.9, "lon": -104.6, "eta": "2026-11-28T08:24:00-07:00",
      "wind_mph": 22, "gust_mph": 38, "rain_in_hr": 0.0, "snow_in_hr": 0.6,
      "level": "high", "reason": "Wind gusts 38 mph" } ],
    "stretches": [ {"from_mile": 0, "to_mile": 12.5, "level": "low"}, "..." ],
    "miles_by_level": {"low": 800, "moderate": 150, "high": 54.2, "severe": 0, "no_travel": 0},
    "average_risk": 0.26 } ],
  "travel_advised": true,
  "rankings": {
    "strict":  { "order": ["A", "B", "C"], "why": "Fewest High miles: 54 versus 120 on Route B." },
    "relaxed": { "order": ["A", "B", "C"], "why": "Fewest High miles: 54 versus 120 on Route B." } } }
```
All routes are scored together so the ranking happens on the server. This request fetches the weather for the checkpoints.

`stretches` says which miles of the route have which level (section 8.5), so the browser colours the line from it and the "halfway to its neighbours" rule stays on the server.

### 7.4 `GET /api/plans/{plan_id}/heatmap`
The corridor grid with a risk level for every square for each of 49 hours (departure hour to +48h).
```json
{ "bounds": {"west": -105.5, "south": 38.9, "east": -87.1, "north": 42.6},
  "cols": 96, "rows": 22,
  "cells": [17, 18, 19, "..."],
  "hours": ["2026-11-28T08:00:00-07:00", "..."],
  "frames": ["0001122...", "..."] }
```
`cells` lists which grid squares are inside the corridor. Each string in `frames` has one digit (0–4) per listed square. The browser asks for this at the same time as the risk. It fetches its own weather, for the grid squares.

### Errors
Every error is `{ "error": "plain-language message" }` with a fitting status: 400 for bad input (including two places with no truck route between them), 404 for an unknown or expired plan, 502 when TomTom or Open-Meteo fails, 503 when an outside service's own limit is reached (the message names the service and whether it was its minute, hour or day limit). The UI shows the message; it never shows a blank map with no explanation.

### Input rules
- `depart_at`: clock time at the origin. Not more than an hour in the past, and at most 13 days ahead (so a 2-day trip still fits inside the 16-day forecast). If any checkpoint falls outside the forecast, the request is rejected with a clear message.
- `load_lb`: the cargo weight, 0 to 80,000. Zero means an empty trailer.
- `interval_miles`: 10, 25 or 50. If the three routes together would need more than 380 checkpoints (a setting), the request is refused with: "10-mile spacing needs more weather lookups than the free weather service allows for a trip this long. Choose 25 or 50 miles." The UI greys out that choice and says why. At 25 miles this covers any trip in the US; at 10 miles, routes up to roughly 1,100 miles.
- Each public address is limited to a modest number of requests per minute, to protect the free allowances.

## 8. The logic (the scored 40%)

### 8.1 Getting three routes
One TomTom call asks for the best truck route plus 2 alternatives, with the vehicle weight and the departure time.

"Load weight" in the brief is read as the **cargo**, not the whole truck. An empty tractor and trailer already weigh about 35,000 lb, so if the brief's 30,000 lb rule meant the whole truck it would apply to every truck and mean nothing. The risk rules therefore use the cargo weight as typed. TomTom wants the whole vehicle's weight, so the server sends cargo + 35,000 lb, capped at 80,000 lb (the US legal limit). The README states this.

No service can promise three different routes. If fewer than 3 come back, the server asks again for a route forced through a detour point: the midpoint of the straight line from start to finish, pushed sideways by about 15% of the trip length, once to each side. A detour route that mostly repeats an existing route is dropped. If there are still fewer than 3, the app shows what it has and says so.

### 8.2 Checkpoints and arrival times
TomTom can return running totals of distance and driving time along the route line (its `progress` list, asked for with `extendedRouteRepresentation=distance` and `=travelTime`). The server places a checkpoint at the start, at every `interval_miles`, and at the end. The arrival time at a checkpoint is departure time plus the driving time to that point, read off the running totals.

TomTom only promises totals for the first and last point and does not say how many it gives in between. Between two known totals the server fills in by distance, which is the method TomTom's own documentation gives. If a real long route shows the list is too sparse to be useful, the fallback is the same fill between the route's turn-by-turn steps.

The speed a truck drives at is left to TomTom's truck mode; the app does not set its own.

**Time zone.** The departure time is read as clock time at the origin. The server learns the origin's time zone from Open-Meteo's time-zone lookup for the origin (one lookup, remembered per place) and turns the typed time into an exact moment. Every time the app shows is in that zone, labelled as such (for example "MST").

### 8.3 Weather at each checkpoint
Weather is looked up at each checkpoint's own position. One Open-Meteo request carries all the checkpoints of the three routes and returns hourly forecasts from the departure hour to the last arrival. For each checkpoint the server takes the hour nearest its arrival time and reads:
- wind speed and wind gusts (mph)
- rain: `rain` + `showers` (inches in that hour)
- snow: `snowfall` (inches of snow in that hour)

If a value is missing, the request fails with a clear message. It is never treated as Low.

Each lookup counts against the free allowance (section 4), so:
- A checkpoint shared by two routes (same spot) is looked up once.
- What a plan has already fetched is kept with the plan. Going from 25 to 50 miles needs nothing new, because every 50-mile checkpoint is also a 25-mile one.
- The 380-checkpoint limit in the input rules keeps one plan inside the per-minute allowance.

### 8.4 Risk level at a checkpoint
Wind uses the higher of wind speed and gusts.

| Level | Number | Wind (mph) | Rain (in/hr) | Snow (in/hr) |
|---|---|---|---|---|
| Low | 0 | under 25 | under 0.10 | under 0.5 |
| Moderate | 1 | 25 to under 35 | 0.10 to under 0.25 | 0.5 to under 1.0 |
| High | 2 | 35 to under 45 | 0.25 to under 0.50 | 1.0 to under 2.0 |
| Severe | 3 | 45 to under 55 | 0.50 to 1.00 | 2.0 to 3.0 |
| No Travel | 4 | 55 and over | over 1.00 | over 3.0 |

The brief's table leaves gaps (34 to 35 mph) and overlaps (0.25 appears twice). The table above settles them: a value on a boundary goes to the higher level, except where the brief says "over" for No Travel.

Load rules, applied to the wind level, using the cargo weight:
- 45 to under 55 mph and load over 30,000 lb: No Travel.
- 35 to under 45 mph and load over 40,000 lb: Severe.
- 55 mph and over: No Travel for any load (already in the table).

The checkpoint's level is the worst of its wind, rain and snow levels. `reason` names whichever one decided it.

### 8.5 Miles per level and average risk
Each checkpoint speaks for the road halfway back to the previous checkpoint and halfway on to the next. The first starts at mile 0 and the last ends at the route's end. So one Severe checkpoint at a 25-mile interval counts as 25 Severe miles.

Average risk is the level numbers (0–4) averaged over the route, weighted by those miles.

### 8.6 Recommendation
Routes are sorted by, in order:
1. Fewest No Travel miles
2. Fewest Severe miles
3. Fewest High miles
4. Lowest average risk (rounded to 2 decimals, so hair-thin differences don't outrank a much faster route)
5. Shortest driving time

Items 2 to 5 are the brief's list. Item 1 is added because the brief defines a No Travel level but leaves it out of the ranking.

If even the top route has No Travel miles, `travel_advised` is false and the UI shows "Travel not advised at this departure time" above the ranking, which is still shown.

`why` is one sentence built from the first rule that separated the winner from the runner-up.

**Two rankings (added 2026-11-29).** The order above, followed exactly, is the *strict* ranking and the default. It can recommend a much slower route for a small difference in average risk. The *relaxed* ranking is the same except at step 4: among routes with the same No Travel, Severe and High miles, those whose average risk is within 0.10 of the calmest one count as equal, and the fastest of them wins. This repeats for second and third place. Steps 1 to 3 are never relaxed. The `/risk` answer carries both (`rankings.strict` and `rankings.relaxed`, each an `order` of route ids and a `why`), so the page switches between them without a request. When relaxed picks a faster route with a close average, its sentence reads "Average risk is close (0.10 versus 0.04 on Route B), and this route is 2h 19m faster."

## 9. The corridor grid and the weather colours

**Server side**
1. Lay a grid of squares over the area around the three routes. The grid is evenly spaced the way the map itself is drawn (Web Mercator), so a picture with one pixel per square lines up exactly when stretched over the map.
2. Keep only squares within about 40 miles of a route line. That is the corridor. The corridor depends only on the routes, not on the 10/25/50 setting.
3. Start with squares about 10 miles wide. If that gives more than 200 squares, make the squares bigger until it fits. The cap is a setting.
4. Download the hourly forecast for every kept square in one request, from the departure hour to 48 hours on. Keep it with the plan.
5. Run each square for each of the 49 hours through the same risk function as the checkpoints, so one set of rules colours both.

Why these caps: Open-Meteo allows 600 positions a minute and 10,000 a day. A plan uses at most 380 checkpoint lookups plus 200 squares, so even the largest plan fits inside one minute. A typical plan (1,000 miles at 25-mile spacing) uses about 320, which allows about 30 new plans a day. Running the same plan again costs nothing.

The squares are about 10 miles wide on short trips and grow on long ones. Measured on Denver to Chicago, where the three routes spread from Kansas to Minnesota: 179 squares, each about 38 miles wide. The README says so.

**Browser side**
1. For each of the 49 hours, paint a tiny picture: one pixel per square, coloured by risk level, see-through outside the corridor. All 49 are painted once when the data arrives.
2. The map stretches the current picture over the corridor with smooth blending between pixels, so it looks soft, not blocky. It sits under the route lines.
3. Moving the slider swaps the picture. No request, no recalculation.
4. The slider label shows the real date and time for that hour, in origin time.
5. A truck marker on each route shows where that truck would be at the slider's hour (worked out from the checkpoint arrival times). It disappears once that route has arrived.

Slider hours count from the departure time, not from "now", because the trip is what the driver cares about.

## 10. Frontend

- React, TypeScript, Vite, Tailwind.
- MapLibre (version 6) used directly (no wrapper library), because the weather picture and markers are hands-on map work anyway. The weather picture uses MapLibre's image layer, whose picture can be swapped in place.
- TanStack Query for the requests: it handles loading and error states, drops stale answers when the form changes mid-flight, and keeps recent results, so going back to 25 miles after trying 50 is instant.
- Request order: create the plan; when it answers, ask for the risk and the weather colours at the same time.
- Changing a place, the departure time or the load creates a new plan. Changing 10/25/50 only asks for the risk again.
- Selecting a route card highlights that route and dims the others. The recommended route is selected by default.
- Risk colours (one set, used for lines, dots, cards, legend and weather picture): green, yellow, orange, red, purple for Low to No Travel.
- Works on a laptop screen first; on a phone the panel stacks above the map.
- The risk rules exist only on the server. The browser only draws what it is given.

## 11. Backend

- Django + Django REST Framework. No database tables.
- One app, `trips`, with one small module per job:

| Module | Job | Talks to the outside? |
|---|---|---|
| `services/tomtom.py` | Routes and address suggestions | Yes |
| `services/weather.py` | Forecast lookups for a list of positions | Yes |
| `services/checkpoints.py` | Place checkpoints, work out arrival times | No |
| `services/grid.py` | Corridor grid of squares | No |
| `services/risk.py` | Thresholds, load rules, level per reading | No |
| `services/ranking.py` | Miles per level, average risk, ordering, "why" sentence | No |
| `services/heatmap.py` | Turn the grid's forecasts into 49 frames | No |
| `services/plans.py` | Keep a plan in memory for an hour; look it up | No |
| `serializers.py`, `views.py`, `urls.py` | Check input, call services, shape output | No |

- The "No" modules are plain functions with no network dependency, so they are easy to test and to explain.
- Plans and outside answers live in an in-memory cache with a limit on how many are kept. The server runs as one process with several threads so the cache is shared.
- The TomTom key comes from an environment variable (`TOMTOM_API_KEY`) and never reaches the browser.
- Every outside call has a time limit. A failed call becomes a clear error and is never kept in the cache.

## 12. Hosting

- One Google Cloud Run service. A single container builds the React app, then Django serves both the API and the built files, so there is one URL and no cross-site setup.
- One instance kept warm at all times, so there is no cold start. Maximum one instance, so the in-memory plans are shared and costs stay flat.
- A fixed outgoing address of its own (Google's Cloud NAT). Open-Meteo counts usage per address, and by default Cloud Run shares addresses with other customers, who could use up the allowance. This costs roughly a dollar a day.
- Everything is paid from the $300 credit.
- Hosting is set up after the app works locally (Arpit's decision, 2026-11-27). The container is built and run on this machine first, so only the Google Cloud steps are new at the end. At least half a working day is kept for them before the deadline.

Repo layout:
```
backend/     Django project and the trips app, with tests
frontend/    React app
Dockerfile
README.md
.env.example
docs/        the design and the build plan
```

## 13. Testing

- Risk levels: a table of readings on and around every boundary, for wind, rain, snow and both load rules.
- Checkpoints: positions and arrival times on a small made-up route; a route shorter than one interval; a route that is an exact multiple of the interval.
- Miles per level and average risk on hand-worked examples.
- Ranking: each rule deciding in turn; a tie falling through to driving time; all routes having No Travel miles.
- Corridor grid: only squares near the route are kept; the cap makes squares bigger.
- Plans: an expired or unknown plan answers 404; asking for the same risk twice fetches weather once; going from 25 to 50 miles fetches nothing.
- The checkpoint limit: a plan needing more than 380 checkpoints is refused with the plain message.
- Each API request with TomTom and Open-Meteo replaced by canned answers, including their failures and a used-up allowance.
- Frontend: type-checking, plus small tests for the two pure helpers (painting a frame, truck position at an hour).

## 14. Risks

| Risk | Handling |
|---|---|
| The free weather allowance (600 positions a minute, 10,000 a day) runs out during review. Two large new plans in the same minute, or about 30 new plans in a day, would hit it. | Caps on checkpoints and squares, nothing fetched twice, own outgoing address. A used-up allowance shows a clear "try again in a minute" message. Real usage is measured during testing. If headroom looks thin, Open-Meteo's paid plan (about $29 for a month) lifts the limits: both caps are settings, 10-mile spacing then works on any trip and the squares get finer. That purchase is Arpit's decision and is not needed to ship. |
| TomTom returns fewer than 3 routes. | Detour fallback in 8.1, and an honest message if still short. |
| TomTom's terms, read on 2026-11-27: the free licence is for internal evaluation and testing, and storing its answers on a server is restricted. No clause requires a TomTom map. | Local building and testing is inside the licence. Before hosting, Arpit decides two things: whether a public demo link is acceptable, and whether the one-hour in-memory plan stays or the browser holds the routes instead. If TomTom is ruled out, the runner-up is HERE (needs a card); only `services/tomtom.py` would change. |
| Arrival times ignore rest breaks, so late checkpoints on multi-day trips are optimistic. | Stated in the UI and README as an assumption. |
| The weather picture could sit slightly off the map if the map does not stretch it the way the grid assumes. | Check early with a test picture against known points. |
| The server restarts and forgets its plans. | The browser re-creates the plan on a 404. The README notes that more than one server would need a shared store. |

### Check these first, before building on them
1. On a real 1,000+ mile truck route: how many routes TomTom returns, and how dense its running time totals are.
2. TomTom's terms (public demo, keeping answers, map background, credit line).
3. That a one-pixel-per-square picture lines up on the map.
4. From the deployed server: that weather requests leave from the fixed address and are accepted.

## 15. Calls Claude made (for Arpit to check)

The brief's risk table, load rules and four ranking preferences are used exactly as written. These are the places where the brief is silent or can be read two ways:

1. The sampling interval (10, 25 or 50 miles) is chosen by the user; default 25.
2. Wind uses the higher of wind speed and gusts.
3. No Travel miles rank ahead of Severe miles, and the app says "Travel not advised" when the best route has any.
4. Boundary values go to the higher level (section 8.4).
5. Each checkpoint speaks for the road halfway to its neighbours (section 8.5).
6. Slider hours count from departure, and a truck marker moves with the slider.
7. The weather colours show the combined risk level, not raw wind or rain.
8. Three routes needing more than 380 checkpoints in total are refused at that spacing with a plain message, because the free weather service counts every position (input rules, section 8.3).
9. The server keeps each plan in memory for an hour (section 7).
10. "Load weight" means cargo. TomTom is sent cargo + 35,000 lb, capped at 80,000 lb.
11. The departure time is clock time at the origin, and all times are shown in origin time.
12. Rest breaks are not modelled.
13. TomTom for routes and address suggestions; Google Cloud Run with one warm instance and its own outgoing address; one container for both halves.

## 16. Left to the builder

- Exact colours, spacing and fonts (use the frontend-design skill).
- Component and hook breakdown in the React app.
- Library versions, the test runner, cache lifetimes, the per-address request limit.
- File and folder names inside `backend/` beyond the module list in section 11.
- Exact grid sizes and the corridor width, within section 9.
- README wording and the Loom outline.
