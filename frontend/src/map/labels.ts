import { Marker, type Map } from 'maplibre-gl'
import type { Plan, Risk } from '../api/types'
import { LEVELS, LEVEL_LABEL, levelColor } from '../lib/colors'
import { formatDuration, formatMiles } from '../lib/format'
import { pointAtMile } from '../lib/slice'
import type { Theme } from '../lib/theme'

// Three labels at most, so they are simply made again on every call.
let markers: Marker[] = []

/** A summary label at the halfway point of each route; clicking one selects that route. */
export function showLabels(
  map: Map,
  plan: Plan | undefined,
  risk: Risk | undefined,
  selectedId: string | null,
  onSelect: (id: string) => void,
  theme: Theme,
): void {
  for (const m of markers) m.remove()
  markers = (plan?.routes ?? []).map((r) => {
    const byLevel = risk?.routes.find((x) => x.id === r.id)?.miles_by_level
    const worst = byLevel && LEVELS.findLast((level) => byLevel[level] > 0)

    const el = document.createElement('button')
    const selected = r.id === selectedId
    el.type = 'button'
    el.setAttribute('aria-pressed', String(selected))
    el.className = `flex items-center gap-1.5 rounded-md border bg-card/95 px-2 py-1 text-tiny text-ink shadow-sm ${
      selected ? 'border-accent ring-1 ring-accent' : 'border-line hover:border-muted/60'
    }`
    if (worst) {
      const dot = document.createElement('span')
      dot.className = 'inline-block size-2.5 shrink-0 rounded-full'
      dot.style.backgroundColor = levelColor(worst, theme)
      el.append(dot)
    }
    const name = document.createElement('span')
    name.className = 'font-semibold'
    name.textContent = `Route ${r.id}`
    const facts = document.createElement('span')
    facts.className = 'tabular-nums text-muted'
    facts.textContent = `${formatDuration(r.duration_seconds)} · ${formatMiles(r.distance_miles)}`
    el.append(name, facts)
    el.setAttribute(
      'aria-label',
      `Route ${r.id}, ${formatDuration(r.duration_seconds)}, ${formatMiles(r.distance_miles)}${worst ? `, worst: ${LEVEL_LABEL[worst]}` : ''}`,
    )
    el.addEventListener('click', (e) => {
      e.stopPropagation() // keep the click off the line underneath
      onSelect(r.id)
    })

    const half = r.geometry_miles[r.geometry_miles.length - 1] / 2
    return new Marker({ element: el }).setLngLat(pointAtMile(r.geometry, r.geometry_miles, half)).addTo(map)
  })
}
