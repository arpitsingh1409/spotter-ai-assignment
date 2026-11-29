import type { FeatureCollection } from 'geojson'
import type { GeoJSONSource, ImageSource, Map } from 'maplibre-gl'
import type { Heatmap } from '../api/types'
import { LEVELS, levelColor, MAP_INK } from '../lib/colors'
import { paintFrame, type Rgba } from '../lib/frames'
import type { Theme } from '../lib/theme'

const SOURCE = 'heatmap'
const LAYER = 'heatmap-picture'
const GRID = 'heatmap-grid'

// How see-through each level is (0 to 255): low is a faint tint that shows the corridor, worse levels are stronger.
// Colour stands out more on the dark map, so the dark tint is a little lighter for the stronger levels.
const ALPHA: Record<Theme, number[]> = { light: [45, 105, 130, 150, 165], dark: [50, 95, 115, 130, 145] }
const palette = (theme: Theme): Rgba[] =>
  LEVELS.map((level, i) => {
    const hex = levelColor(level, theme)
    return [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)).concat(ALPHA[theme][i]) as Rgba
  })

// All 49 pictures, painted once per answer and theme. The answer object is the key, so a new plan gets new pictures,
// and a theme change repaints from the answer already held, without asking the server again.
const painted = new WeakMap<Heatmap, Partial<Record<Theme, ImageData[]>>>()

function paint(h: Heatmap, theme: Theme): ImageData[] {
  const colours = palette(theme)
  return h.frames.map((frame) => new ImageData(paintFrame(h.cols, h.rows, h.cells, frame, colours), h.cols, h.rows))
}

function pictures(h: Heatmap, theme: Theme): ImageData[] {
  const byTheme = painted.get(h) ?? {}
  painted.set(h, byTheme)
  return (byTheme[theme] ??= paint(h, theme))
}

/**
 * Shows the weather picture for `hour` over the corridor, under the route lines. Swapping the hour hands the map a
 * picture that is already painted, so it makes no request; a fade time of 0 stops it flashing between pictures.
 */
export function showHeatmap(map: Map, heatmap: Heatmap | undefined, hour: number, theme: Theme): void {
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
          // The picture fades in, unless the person has asked for less motion.
          'raster-opacity-transition': { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 400, delay: 0 },
          'raster-fade-duration': 0,
          'raster-resampling': 'linear',
        },
      },
      under,
    )
    if (new URLSearchParams(location.search).get('debug') === 'grid') {
      map.addSource(GRID, { type: 'geojson', data: gridOutlines(heatmap) })
      map.addLayer({ id: GRID, type: 'line', source: GRID, paint: { 'line-color': MAP_INK[theme].truck, 'line-width': 1 } }, under)
    }
  }
  map.getSource<ImageSource>(SOURCE)!.updateImage({ image: pictures(heatmap, theme)[hour], coordinates })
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
