import type { FeatureCollection } from 'geojson'
import { Popup, type GeoJSONSource, type Map } from 'maplibre-gl'
import type { CheckpointRisk, Risk } from '../api/types'
import { LEVEL_COLOR, LEVEL_LABEL, ROUTE_CASING } from '../lib/colors'
import { formatInZone } from '../lib/format'

const SOURCE = 'checkpoints'
// The map is made once, so one box for it is enough.
const popup = new Popup({ closeButton: true, maxWidth: '260px', offset: 8 })
// The click handler is made once, so it reads the latest checkpoints and zone from here.
type Dot = { routeId: string; checkpoint: CheckpointRisk }
let current: { dots: Dot[]; timeZone: string } = { dots: [], timeZone: 'UTC' }

function row(box: HTMLElement, label: string, value: string): void {
  const line = document.createElement('div')
  line.className = 'flex justify-between gap-4'
  const name = document.createElement('span')
  name.className = 'text-muted'
  name.textContent = label
  const text = document.createElement('span')
  text.className = 'tabular-nums'
  text.textContent = value
  line.append(name, text)
  box.append(line)
}

function details({ routeId, checkpoint: c }: Dot, timeZone: string): HTMLElement {
  const box = document.createElement('div')
  box.className = 'space-y-0.5 text-[13px] text-ink'
  const title = document.createElement('div')
  title.className = 'mb-1 flex items-center gap-2 text-[14px] font-semibold'
  const dot = document.createElement('span')
  dot.className = 'inline-block size-2.5 rounded-full'
  dot.style.backgroundColor = LEVEL_COLOR[c.level]
  title.append(dot, `Route ${routeId} · Mile ${c.mile} · ${LEVEL_LABEL[c.level]}`)
  box.append(title)
  row(box, 'Arrives', formatInZone(c.eta, timeZone))
  // The numbers as the server classified them, so they agree with the level.
  row(box, 'Wind', `${c.wind_mph} mph`)
  row(box, 'Gusts', `${c.gust_mph} mph`)
  row(box, 'Rain', `${c.rain_in_hr} in/hr`)
  row(box, 'Snow', `${c.snow_in_hr} in/hr`)
  const reason = document.createElement('p')
  reason.className = 'mt-1 text-muted'
  reason.textContent = c.reason
  box.append(reason)
  return box
}

/**
 * A dot per checkpoint of every route; the other routes' dots are faded and smaller, like their lines, and the
 * selected route's sit on top. Clicking any dot shows its weather. Safe to call repeatedly.
 */
export function showCheckpoints(map: Map, risk: Risk | undefined, selectedId: string | null, timeZone: string): void {
  popup.remove() // a box left open would describe the old route or plan
  const dots: Dot[] = (risk?.routes ?? []).flatMap((r) => r.checkpoints.map((checkpoint) => ({ routeId: r.id, checkpoint })))
  const data: FeatureCollection = {
    type: 'FeatureCollection',
    features: dots.map(({ routeId, checkpoint: c }, i) => ({
      type: 'Feature',
      properties: {
        i,
        color: LEVEL_COLOR[c.level],
        selected: routeId === selectedId,
        dimmed: selectedId !== null && routeId !== selectedId,
      },
      geometry: { type: 'Point', coordinates: [c.lon, c.lat] },
    })),
  }

  current = { dots, timeZone }
  const source = map.getSource<GeoJSONSource>(SOURCE)
  if (source) {
    source.setData(data)
    return
  }
  map.addSource(SOURCE, { type: 'geojson', data })
  map.addLayer({
    id: 'checkpoints-dot',
    type: 'circle',
    source: SOURCE,
    layout: { 'circle-sort-key': ['case', ['get', 'selected'], 1, 0] },
    paint: {
      'circle-color': ['get', 'color'],
      'circle-radius': ['interpolate', ['linear'], ['zoom'],
        4, ['case', ['get', 'dimmed'], 2.5, 3.5],
        9, ['case', ['get', 'dimmed'], 4.5, 6]],
      'circle-opacity': ['case', ['get', 'dimmed'], 0.4, 1],
      'circle-stroke-color': ROUTE_CASING,
      'circle-stroke-width': 1.5,
      'circle-stroke-opacity': ['case', ['get', 'dimmed'], 0.5, 1],
    },
  })
  map.on('mouseenter', 'checkpoints-dot', () => (map.getCanvas().style.cursor = 'pointer'))
  map.on('mouseleave', 'checkpoints-dot', () => (map.getCanvas().style.cursor = ''))
  map.on('click', 'checkpoints-dot', (e) => {
    const dot = current.dots[e.features?.[0]?.properties.i]
    if (dot) popup.setLngLat([dot.checkpoint.lon, dot.checkpoint.lat]).setDOMContent(details(dot, current.timeZone)).addTo(map)
  })
}
