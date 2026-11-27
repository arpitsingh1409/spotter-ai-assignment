import type { Feature, FeatureCollection } from 'geojson'
import { LngLatBounds, type GeoJSONSource, type Map, type Subscription } from 'maplibre-gl'
import type { Plan, Risk } from '../api/types'
import { LEVEL_COLOR, ROUTE_CASING, ROUTE_GREY } from '../lib/colors'
import { sliceLine } from '../lib/slice'

const SOURCE = 'routes'

/**
 * Draws the plan's routes, each cut into the server's stretches and coloured by their level (grey until the risk
 * is known). Safe to call on every render: the source and layers are made once.
 */
export function showRoutes(map: Map, plan: Plan | undefined, risk: Risk | undefined, selectedId: string | null): void {
  const features: Feature[] = (plan?.routes ?? []).flatMap((r) => {
    const properties = { id: r.id, selected: r.id === selectedId, dimmed: selectedId !== null && r.id !== selectedId }
    const stretches = risk?.routes.find((x) => x.id === r.id)?.stretches
    const pieces = stretches
      ? stretches.map((s) => ({
          color: LEVEL_COLOR[s.level],
          coordinates: sliceLine(r.geometry, r.geometry_miles, s.from_mile, s.to_mile),
        }))
      : [{ color: ROUTE_GREY, coordinates: r.geometry }]
    return pieces.map(({ color, coordinates }) => ({
      type: 'Feature' as const,
      properties: { ...properties, color },
      geometry: { type: 'LineString' as const, coordinates },
    }))
  })
  const data: FeatureCollection = { type: 'FeatureCollection', features }

  const source = map.getSource<GeoJSONSource>(SOURCE)
  if (source) {
    source.setData(data)
    return
  }
  map.addSource(SOURCE, { type: 'geojson', data })
  map.addLayer({
    id: 'routes-casing',
    type: 'line',
    source: SOURCE,
    layout: { 'line-join': 'round', 'line-cap': 'round', 'line-sort-key': ['case', ['get', 'selected'], 1, 0] },
    paint: {
      'line-color': ROUTE_CASING,
      'line-width': ['case', ['get', 'selected'], 10, 7],
      'line-opacity': ['case', ['get', 'dimmed'], 0.5, 1],
    },
  })
  map.addLayer({
    id: 'routes-line',
    type: 'line',
    source: SOURCE,
    layout: { 'line-join': 'round', 'line-cap': 'round', 'line-sort-key': ['case', ['get', 'selected'], 1, 0] },
    paint: {
      'line-color': ['get', 'color'],
      'line-width': ['case', ['get', 'selected'], 6, 4],
      'line-opacity': ['case', ['get', 'dimmed'], 0.4, 1],
    },
  })
  map.on('mouseenter', 'routes-line', () => (map.getCanvas().style.cursor = 'pointer'))
  map.on('mouseleave', 'routes-line', () => (map.getCanvas().style.cursor = ''))
}

/** Calls `onSelect` with the route id when a line is clicked. Call after the first showRoutes. */
export function onRouteClick(map: Map, onSelect: (id: string) => void): Subscription {
  return map.on('click', 'routes-line', (e) => {
    // A click on a checkpoint dot opens its box and must not pick the line under it.
    if (map.getLayer('checkpoints-dot') && map.queryRenderedFeatures(e.point, { layers: ['checkpoints-dot'] }).length) return
    const id = e.features?.[0]?.properties.id
    if (typeof id === 'string') onSelect(id)
  })
}

export function fitToRoutes(map: Map, plan: Plan): void {
  const bounds = new LngLatBounds()
  for (const r of plan.routes) for (const p of r.geometry) bounds.extend(p)
  if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 60, duration: 900 })
}
