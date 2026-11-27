import type { FeatureCollection } from 'geojson'
import type { GeoJSONSource, ImageSource, Map } from 'maplibre-gl'
import type { Heatmap } from '../api/types'
import { LEVELS, LEVEL_COLOR } from '../lib/colors'
import { paintFrame, type Rgba } from '../lib/frames'

const SOURCE = 'heatmap'
const LAYER = 'heatmap-picture'
const GRID = 'heatmap-grid'

// How see-through each level is (0 to 255): low is a faint tint that shows the corridor, worse levels are stronger.
const ALPHA = [45, 105, 130, 150, 165]
const PALETTE: Rgba[] = LEVELS.map((level, i) => {
  const hex = LEVEL_COLOR[level]
  return [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)).concat(ALPHA[i]) as Rgba
})

// All 49 pictures, painted once per answer; the answer object itself is the key, so a new plan gets new pictures.
const painted = new WeakMap<Heatmap, ImageData[]>()

function pictures(h: Heatmap): ImageData[] {
  let all = painted.get(h)
  if (!all) {
    all = h.frames.map((frame) => new ImageData(paintFrame(h.cols, h.rows, h.cells, frame, PALETTE), h.cols, h.rows))
    painted.set(h, all)
  }
  return all
}

/**
 * Shows the weather picture for `hour` over the corridor, under the route lines. Swapping the hour hands the map a
 * picture that is already painted, so it makes no request; a fade time of 0 stops it flashing between pictures.
 */
export function showHeatmap(map: Map, heatmap: Heatmap | undefined, hour: number): void {
  if (map.getLayer(GRID)) map.getSource<GeoJSONSource>(GRID)!.setData(gridOutlines(heatmap))
  if (!heatmap) {
    // Fades the old plan's picture out; the next plan's picture replaces it.
    if (map.getLayer(LAYER)) map.setPaintProperty(LAYER, 'raster-opacity', 0)
    return
  }
  const { west, south, east, north } = heatmap.bounds
  const coordinates: [[number, number], [number, number], [number, number], [number, number]] = [
    [west, north], [east, north], [east, south], [west, south],
  ]
  if (!map.getSource(SOURCE)) {
    const under = map.getLayer('routes-casing') ? 'routes-casing' : undefined
    map.addSource(SOURCE, { type: 'image', coordinates })
    map.addLayer(
      {
        id: LAYER,
        type: 'raster',
        source: SOURCE,
        paint: {
          'raster-opacity': 0,
          'raster-opacity-transition': { duration: 400, delay: 0 },
          'raster-fade-duration': 0,
          'raster-resampling': 'linear',
        },
      },
      under,
    )
    if (new URLSearchParams(location.search).get('debug') === 'grid') {
      map.addSource(GRID, { type: 'geojson', data: gridOutlines(heatmap) })
      map.addLayer({ id: GRID, type: 'line', source: GRID, paint: { 'line-color': '#1b2129', 'line-width': 1 } }, under)
    }
  }
  map.getSource<ImageSource>(SOURCE)!.updateImage({ image: pictures(heatmap)[hour], coordinates })
  map.setPaintProperty(LAYER, 'raster-opacity', 1)
}

// Debug aid for `?debug=grid`: the outline of every kept square, spaced the way the server spaces them
// (columns evenly in longitude, rows evenly in Mercator height), to check the picture lines up.
const toY = (lat: number) => Math.asinh(Math.tan((lat * Math.PI) / 180))
const toLat = (y: number) => (Math.atan(Math.sinh(y)) * 180) / Math.PI

function gridOutlines(h: Heatmap | undefined): FeatureCollection {
  if (!h) return { type: 'FeatureCollection', features: [] }
  const { west, east } = h.bounds
  const [north, south] = [toY(h.bounds.north), toY(h.bounds.south)]
  const lon = (col: number) => west + (col * (east - west)) / h.cols
  const lat = (row: number) => toLat(north - (row * (north - south)) / h.rows)
  return {
    type: 'FeatureCollection',
    features: h.cells.map((cell) => {
      const [row, col] = [Math.floor(cell / h.cols), cell % h.cols]
      const ring = [[col, row], [col + 1, row], [col + 1, row + 1], [col, row + 1], [col, row]]
      return {
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates: ring.map(([c, r]) => [lon(c), lat(r)]) },
      }
    }),
  }
}
