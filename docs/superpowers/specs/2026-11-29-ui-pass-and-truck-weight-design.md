# UI Pass, Light and Dark Mode, and Truck Weight: Short Design

Date: 2026-11-29. Status: approved by Arpit on 2026-11-29 (he chose "Polish + light/dark" and asked for the truck weight to be shown).

This is a small follow-up to `2026-11-27-weather-aware-truck-routing-design.md`. That design still holds; this note only adds to it.

## Why

The brief gives 40% to "UI, map and heatmap smoothness and performance". The app works; this pass makes it look finished, adds a dark theme, and makes two assumptions visible on screen that until now lived only in the README: the departure clock and the truck's weight.

## What changes

**1. Light and dark theme**
- The page follows the device's setting on the first visit. A switch in the panel header changes it, and the choice is remembered in the browser.
- All colours come from one set of named values with a light and a dark version. Risk colours stay the same five (green, yellow, orange, red, purple), tuned so they read on both maps, and still come from `lib/colors.ts`.
- The map background changes with the theme (OpenFreeMap's light and dark styles). Routes, checkpoints, labels, the weather picture, the trucks and the slider stay in place when the theme changes. Changing the theme makes no request to the app's own server.
- No flash of the wrong theme while the page loads.

**2. Polish (same layout)**
- A panel header with the app name, one line saying what it does, and the theme switch.
- Clearer steps in the type sizes, even spacing, and tidier cards: rank, route name, driving time, arrival, the risk bar, the numbers line, the reason.
- Map labels, the checkpoint box, the legend and the slider follow the theme and share one look. The slider shows marks at 0, 12, 24, 36 and 48 hours.
- Before the first search the map shows a short hint instead of nothing.
- Visible focus on every control; nothing moves for people who ask for reduced motion.

**3. The departure clock, said on screen**
The Leave box opens a calendar with the time under it; only days the server accepts can be picked. Under the box: "Origin's local time, like all times on this page. Prefilled with the next full hour, US Eastern."

**4. The truck's weight, shown and adjustable**
- The brief's three inputs stay. A fourth box, "Empty truck and trailer", is pre-filled with 35,000 lb and may be changed.
- Under the two weight boxes one line shows the whole truck: load plus empty truck. This is the weight the route service is told, so it picks roads a truck that heavy may take.
- The route service is never told more than 80,000 lb, the US legal limit. When that limit applies, the line says so.
- The brief's risk rules keep using the load only. Nothing about risk or ranking changes.

## Approaches considered

| Option | Why not / why |
|---|---|
| Dark mode only | Leaves the rest looking unfinished. |
| Mockups first, then build | Closer to taste, but costs hours with the deadline near. |
| **Polish the current layout and add both themes (picked by Arpit)** | Most visible gain for the time. |

For the truck weight, Arpit offered two ways: show the total with 35,000 lb assumed, or let the user type the truck's weight. Claude's call: do both in one, a pre-filled box that can be changed, because it states the assumption and lets it be corrected.

## Non-goals

- No change to the layout, the requests, the risk rules or the ranking.
- No new features beyond the above: no play button, no extra map layers.
- No new libraries.

## Left to the builder

Exact colours, type and spacing (use the frontend-design skill), within the rules above.
