# UI Pass, Light and Dark Mode, and Truck Weight Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the finished app look finished: light and dark themes, a polish pass on the current layout, the departure clock stated on screen, and the truck's whole weight shown and adjustable.

**Architecture:** The server gains one optional input (`truck_lb`) and reports the weight it told the route service. The React app gains a theme (CSS variables, a switch, a dark map style) and a tidier panel. No request flow, risk rule or ranking changes.

**Tech Stack:** Django REST Framework, pytest; React, TypeScript, Tailwind, MapLibre GL JS, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-29-ui-pass-and-truck-weight-design.md` (and the main design it extends, `docs/superpowers/specs/2026-11-27-weather-aware-truck-routing-design.md`).

## Global Constraints

- The brief's risk table, load rules and ranking order do not change. Risk uses the load only; `truck_lb` never reaches `risk.py` or `ranking.py`.
- The browser never classifies risk or ranks routes. Every colour comes from `frontend/src/lib/colors.ts`.
- Settings stay the source of the numbers: `EMPTY_TRUCK_LB = 35000`, `MAX_GROSS_LB = 80000`.
- Every error body is `{ "error": "<one plain-language sentence>" }`.
- All text a user can read is plain language with no jargon.
- No new dependencies. The browser contacts only the app's own `/api` and OpenFreeMap.
- Changing the theme or moving the slider makes no request to `/api`.
- The map is created once. Map drawing functions are safe to call repeatedly and leave nothing stale.
- The test suite makes no live outside calls. Never open, print or modify `backend/.env`.
- One commit per task.

## Review Focus

1. **Theme switched while a trip is on screen.** Routes, dots, labels, weather picture, trucks and the open checkpoint box must all still be there and correct after the map style changes. (Task 2, checked in the browser.)
2. **Whole truck over 80,000 lb.** Load 60,000 with truck 35,000: the route service is told 80,000 and the answer says the limit applied. (Task 1 test.)
3. **Truck box left empty or not a number.** One plain sentence, no silent zero. (Task 1 test, Task 2 behaviour.)
4. **A stored theme the browser cannot read back** (storage blocked). The page still loads, following the device setting. (Task 2 test.)
5. **Old clients sending no `truck_lb`.** The server assumes 35,000 lb. (Task 1 test.)

---

### Task 1: Truck weight on the server

**Files:**
- Modify: `backend/trips/serializers.py`, `backend/trips/services/plans.py`, `backend/trips/services/types.py`, `backend/trips/views.py`
- Test: `backend/trips/tests/test_plans.py`, `backend/trips/tests/test_api.py`

**Interfaces:**
- Consumes: `settings.EMPTY_TRUCK_LB`, `settings.MAX_GROSS_LB`, `tomtom.fetch_routes(origin, destination, depart_at, gross_weight_kg)`.
- Produces:
  - `POST /api/plans` accepts optional `"truck_lb"` (whole number, 0 to 80,000; when missing, `settings.EMPTY_TRUCK_LB`).
  - `plans.create_plan(origin, destination, depart_at_local, load_lb, truck_lb=None) -> Plan`.
  - `Plan` gains `truck_lb: int` and `gross_lb: int` (what the route service was told). Both have defaults so existing code that builds a `Plan` keeps working.
  - The plan answer gains `"empty_truck_lb"`, `"truck_weight_lb"` and `"truck_weight_capped"` (true when load plus truck was over `MAX_GROSS_LB`).

- [ ] **Step 1: Write the failing tests**

```python
# test_plans.py (same fixtures as the existing plan tests)
#  load 38000, no truck_lb          -> plan.truck_lb == 35000, plan.gross_lb == 73000,
#                                      fetch_routes got gross_weight_kg == round(73000 * 0.45359237)
#  load 38000, truck_lb 30000       -> gross_lb == 68000
#  load 60000, truck_lb 35000       -> gross_lb == 80000 (never more than MAX_GROSS_LB)
#  describe(plan) has empty_truck_lb 35000, truck_weight_lb 73000, truck_weight_capped False;
#     for the 60000 case truck_weight_lb 80000 and truck_weight_capped True
# test_api.py
#  POST without truck_lb            -> 200, "empty_truck_lb": 35000, "truck_weight_lb": 73000
#  POST with truck_lb 30000         -> "truck_weight_lb": 68000
#  POST with truck_lb -1 or 80001   -> 400 {"error": "Empty truck weight must be between 0 and 80,000 lb."}
#  POST with truck_lb null or "abc" -> 400 with the same sentence
#  risk for two plans that differ only in truck_lb gives identical levels, miles_by_level and ranks
```
Write each line as real code with the assertions stated.

- [ ] **Step 2: Run** `.venv/bin/pytest trips/tests/test_plans.py trips/tests/test_api.py -q` from `backend/`. Expected: the new tests fail.
- [ ] **Step 3: Implement.** The only arithmetic is `gross_lb = min(load_lb + truck_lb, MAX_GROSS_LB)`, replacing the existing `load_lb + EMPTY_TRUCK_LB` line. `load_lb` keeps its own rule and sentence.
- [ ] **Step 4: Run** `.venv/bin/pytest -q`. Expected: everything passes with no warnings.
- [ ] **Step 5: Commit.** `feat: optional empty-truck weight and the whole-truck weight in the plan answer`.

---

### Task 2: Themes, polish, clock hint and truck weight in the browser

**Files:**
- Create: `frontend/src/lib/theme.ts`, `frontend/src/lib/theme.test.ts`, `frontend/src/hooks/useTheme.ts`, `frontend/src/components/ThemeSwitch.tsx`
- Modify: `frontend/index.html`, `frontend/src/index.css`, `frontend/src/lib/colors.ts`, `frontend/src/api/types.ts`, `frontend/src/App.tsx`, the components in `frontend/src/components/`, and the map modules in `frontend/src/map/`

**Interfaces:**
- Consumes: Task 1's fields. `TripInput` gains `truck_lb: number`; `Plan` gains `empty_truck_lb: number`, `truck_weight_lb: number`, `truck_weight_capped: boolean`.
- Produces:
  - `lib/theme.ts`: `type Theme = 'light' | 'dark'`; `resolveTheme(stored: string | null, prefersDark: boolean): Theme`; `MAP_STYLE: Record<Theme, string>` (OpenFreeMap style addresses).
  - `hooks/useTheme.ts`: `useTheme(): { theme: Theme; toggle(): void }`.
  - `lib/colors.ts`: the level colours for a theme, for example `levelColor(level, theme)`; every caller passes the theme.

- [ ] **Step 1: Set the look.** Use the frontend-design skill. Choose the named colour values for both themes, the type steps and spacing. Keep the layout.
- [ ] **Step 2: Write the failing tests**

```ts
// lib/theme.test.ts
expect(resolveTheme('dark', false)).toBe('dark')
expect(resolveTheme('light', true)).toBe('light')
expect(resolveTheme(null, true)).toBe('dark')       // nothing stored: follow the device
expect(resolveTheme(null, false)).toBe('light')
expect(resolveTheme('purple', true)).toBe('dark')   // an unknown stored value is ignored
// colours: every level has a colour in both themes, and all ten are valid CSS colours
```

- [ ] **Step 3: Build it**, as the spec's four numbered parts describe:
  - Theme: follows the device on first visit; the switch changes it and remembers it; reading or writing the stored choice must never throw (storage can be blocked). A tiny script in `index.html` sets the theme before the page paints.
  - Map: when the theme changes, the map takes the other OpenFreeMap style, and once that style has loaded every map drawing function runs again so routes, dots, labels, the weather picture and trucks come back as they were. No request to `/api`.
  - Polish: header, type steps, spacing, cards, legend, slider marks at 0, 12, 24, 36, 48, the hint on the empty map, focus rings, reduced motion.
  - Under Leave: "Clock time at the origin. Starts at the next full hour on the US Eastern clock."
  - "Empty truck and trailer" box, pre-filled 35,000, under Load. Under both boxes one line: before a search, "Whole truck: 73,000 lb (load plus empty truck)." from the two boxes; once a plan for these inputs is on screen, the server's `truck_weight_lb`, and when `truck_weight_capped` is true, "Whole truck: 80,000 lb, the US legal limit."
  - An empty or non-numeric truck box is sent as `null`, so the server's sentence shows.
- [ ] **Step 4: Verify.** `npm test` and `npm run build` pass. List what must be checked in a browser in both themes.
- [ ] **Step 5: Commit.** `feat: light and dark themes, UI polish and the truck weight on screen`.

---

### Task 3: README refresh

**Files:**
- Modify: `README.md`, `.env.example` only if a variable changed

- [ ] **Step 1: Update the README to match the code:** the fourth input and the whole-truck line (assumptions, the API example for `POST /api/plans` with `truck_lb` and the three new answer fields, the brief-line table); light and dark themes (one line under what the user sees); the Leave hint wording; remove the screenshot at the top and the link to the alignment picture (both files are leaving the repo), keeping the `?debug=grid` sentence without the link; confirm the test counts by running the suites.
- [ ] **Step 2: Check** every changed sentence against the code.
- [ ] **Step 3: Commit.** `docs: README for themes and truck weight`.

## Publishing (done by the controller after the three tasks)

1. Publish the code, the README, the designs and the plans. Working notes, drafts and editor settings stay out of the published repo.
2. Merge `build` into `main`, create the public GitHub repo `spotter-ai-assignment`, push `main`.
