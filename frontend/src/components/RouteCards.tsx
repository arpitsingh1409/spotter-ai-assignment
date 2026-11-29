import type { Plan, Ranking, Risk, RouteRisk } from '../api/types'
import { LEVELS, LEVEL_LABEL, levelColor } from '../lib/colors'
import { formatDuration, formatInZone, formatMiles, riskSummary } from '../lib/format'
import type { Theme } from '../lib/theme'

interface Props {
  plan: Plan
  risk?: Risk
  /** The order to show the routes in; the first is the recommended one. */
  ranking?: Ranking
  selectedId: string | null
  onSelect(id: string): void
  theme: Theme
}

function RiskBar({ route, theme }: { route: RouteRisk; theme: Theme }) {
  const parts = LEVELS.filter((level) => route.miles_by_level[level] > 0)
  return (
    <div
      role="img"
      aria-label={parts.map((level) => `${LEVEL_LABEL[level]} ${formatMiles(route.miles_by_level[level])}`).join(', ')}
      className="mt-3 flex h-2 gap-px overflow-hidden rounded-full bg-line"
    >
      {parts.map((level) => (
        <div key={level} style={{ flexGrow: route.miles_by_level[level], backgroundColor: levelColor(level, theme) }} />
      ))}
    </div>
  )
}

/** Three grey cards the size of real ones, shown while the plan loads. */
export function RouteCardsPlaceholder() {
  return (
    <ul aria-hidden="true" className="space-y-2">
      {[0, 1, 2].map((i) => (
        <li key={i} className="rounded-md border border-line bg-card px-4 py-3 motion-safe:animate-pulse">
          <div className="h-[22px] w-1/3 rounded bg-line" />
          <div className="mt-1 h-[28px] w-1/2 rounded bg-line" />
          <div className="mt-0.5 h-[19px] w-2/3 rounded bg-line" />
          <div className="mt-3 h-2 rounded-full bg-line" />
          <div className="mt-1.5 h-[19px] w-3/4 rounded bg-line" />
        </li>
      ))}
    </ul>
  )
}

export default function RouteCards({ plan, risk, ranking, selectedId, onSelect, theme }: Props) {
  const riskOf = (id: string) => risk?.routes.find((x) => x.id === id)
  const rankOf = (id: string) => (ranking ? ranking.order.indexOf(id) + 1 : 0)
  const routes = ranking ? [...plan.routes].sort((a, b) => rankOf(a.id) - rankOf(b.id)) : plan.routes
  return (
    <section aria-label="Routes" className="space-y-2">
      {plan.note && <p className="rounded-md border border-line bg-card px-3 py-2 text-small text-muted">{plan.note}</p>}
      <ul className="space-y-2">
        {routes.map((r) => {
          const selected = r.id === selectedId
          const routeRisk = riskOf(r.id)
          const recommended = r.id === ranking?.order[0]
          return (
            <li key={r.id}>
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => onSelect(r.id)}
                className={`w-full rounded-md border bg-card px-4 py-3 text-left transition-colors ${
                  selected ? 'border-accent ring-1 ring-accent' : 'border-line hover:border-muted/60'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-body font-semibold">
                    {ranking && (
                      <span
                        className={`grid size-[22px] place-items-center rounded-md text-small tabular-nums ${
                          recommended ? 'bg-accent text-on-accent' : 'bg-paper text-muted'
                        }`}
                      >
                        <span className="sr-only">Rank </span>
                        {rankOf(r.id)}
                      </span>
                    )}
                    Route {r.id}
                    {recommended && (
                      <span className="rounded-md bg-accent-soft px-1.5 py-0.5 text-tiny font-semibold text-accent">
                        Recommended
                      </span>
                    )}
                  </span>
                  <span className="text-small tabular-nums text-muted">{formatMiles(r.distance_miles)}</span>
                </div>
                <div className="mt-1 text-figure font-semibold tracking-tight tabular-nums">
                  {formatDuration(r.duration_seconds)}
                </div>
                <div className="mt-0.5 text-small tabular-nums text-muted">
                  Arrives {formatInZone(r.arrive_at, plan.origin_time_zone)}
                </div>
                {routeRisk ? <RiskBar route={routeRisk} theme={theme} /> : <div className="mt-3 h-2 rounded-full bg-line" />}
                {routeRisk ? (
                  <div className="mt-1.5 text-small text-muted tabular-nums">{riskSummary(routeRisk)}</div>
                ) : (
                  <div className="mt-1.5 h-[19px] w-3/4 rounded bg-line" />
                )}
                {recommended && <p className="mt-2 border-t border-line pt-2 text-small text-ink">{ranking?.why}</p>}
              </button>
            </li>
          )
        })}
      </ul>
      <p className="text-small text-muted">Arrival times assume continuous driving, with no rest breaks.</p>
    </section>
  )
}
