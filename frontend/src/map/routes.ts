import type { FeatureCollection } from 'geojson'
import { LngLatBounds, type GeoJSONSource, type Map } from 'maplibre-gl'
import type { Plan, Risk } from '../api/types'
import { ROUTE_CASING, ROUTE_GREY } from '../lib/colors'

const SOURCE = 'routes'

/** Draws the plan's routes. Safe to call on every render: the source and layers are made once. */
export function showRoutes(map: Map, plan: Plan | undefined, _risk: Risk | undefined, selectedId: string | null): void {
  const data: FeatureCollection = {
    type: 'FeatureCollection',
    features: (plan?.routes ?? []).map((r) => ({
      type: 'Feature',
      properties: {
        id: r.id,
        selected: r.id === selectedId,
        dimmed: selectedId !== null && r.id !== selectedId,
      },
      geometry: { type: 'LineString', coordinates: r.geometry },
    })),
  }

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
      'line-color': ROUTE_GREY,
      'line-width': ['case', ['get', 'selected'], 6, 4],
      'line-opacity': ['case', ['get', 'dimmed'], 0.4, 1],
    },
  })
}

export function fitToRoutes(map: Map, plan: Plan): void {
  const bounds = new LngLatBounds()
  for (const r of plan.routes) for (const p of r.geometry) bounds.extend(p)
  if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 60, duration: 900 })
}
