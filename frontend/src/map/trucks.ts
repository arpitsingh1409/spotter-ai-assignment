import type { FeatureCollection } from 'geojson'
import type { GeoJSONSource, Map } from 'maplibre-gl'
import type { Plan, Risk } from '../api/types'
import { MAP_INK } from '../lib/colors'
import { pointAtMile } from '../lib/slice'
import type { Theme } from '../lib/theme'
import { mileAtTime } from '../lib/truck'

const SOURCE = 'trucks'

/**
 * A marker on each route where its truck is at `timeMs`, worked out from the checkpoint arrival times; none once that
 * route has arrived, and none at all when `timeMs` is null. Kept in a map layer, so the map itself holds them and a
 * new plan simply replaces them. Safe to call repeatedly.
 */
export function showTrucks(map: Map, plan: Plan | undefined, risk: Risk | undefined, timeMs: number | null, theme: Theme): void {
  const data: FeatureCollection = { type: 'FeatureCollection', features: [] }
  for (const r of plan?.routes ?? []) {
    const checkpoints = risk?.routes.find((x) => x.id === r.id)?.checkpoints
    const mile = checkpoints && timeMs !== null ? mileAtTime(checkpoints, timeMs) : null
    if (mile === null) continue
    data.features.push({
      type: 'Feature',
      properties: { id: r.id },
      geometry: { type: 'Point', coordinates: pointAtMile(r.geometry, r.geometry_miles, mile) },
    })
  }

  const source = map.getSource<GeoJSONSource>(SOURCE)
  if (source) {
    source.setData(data)
    return
  }
  map.addSource(SOURCE, { type: 'geojson', data })
  map.addLayer({
    id: 'trucks-dot',
    type: 'circle',
    source: SOURCE,
    paint: {
      'circle-color': MAP_INK[theme].truck,
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 6, 9, 9],
      'circle-stroke-color': MAP_INK[theme].casing,
      'circle-stroke-width': 2.5,
    },
  })
}
