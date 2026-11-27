import type { Plan, Risk, RouteRisk } from '../api/types'
import { LEVELS, LEVEL_COLOR, LEVEL_LABEL } from '../lib/colors'
import { formatDuration, formatInZone, formatMiles, riskSummary } from '../lib/format'

interface Props {
  plan: Plan
  risk?: Risk
  selectedId: string | null
  onSelect(id: string): void
}

function RiskBar({ route }: { route: RouteRisk }) {
  const parts = LEVELS.filter((level) => route.miles_by_level[level] > 0)
  return (
    <div
      role="img"
      aria-label={parts.map((level) => `${LEVEL_LABEL[level]} ${formatMiles(route.miles_by_level[level])}`).join(', ')}
      className="mt-2 flex h-2 overflow-hidden rounded-full bg-line"
    >
      {parts.map((level) => (
        <div key={level} style={{ flexGrow: route.miles_by_level[level], backgroundColor: LEVEL_COLOR[level] }} />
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
          <div className="mt-1 h-[30px] w-1/2 rounded bg-line" />
          <div className="mt-1 h-[19px] w-2/3 rounded bg-line" />
          <div className="mt-2 h-2 rounded-full bg-line" />
          <div className="mt-1 h-[19px] w-3/4 rounded bg-line" />
        </li>
      ))}
    </ul>
  )
}

export default function RouteCards({ plan, risk, selectedId, onSelect }: Props) {
  const riskOf = (id: string) => risk?.routes.find((x) => x.id === id)
  const routes = risk ? [...plan.routes].sort((a, b) => (riskOf(a.id)?.rank ?? 0) - (riskOf(b.id)?.rank ?? 0)) : plan.routes
  return (
    <section aria-label="Routes" className="space-y-2">
      {plan.note && <p className="rounded-md bg-card px-3 py-2 text-[14px] text-muted">{plan.note}</p>}
      <ul className="space-y-2">
        {routes.map((r) => {
          const selected = r.id === selectedId
          const routeRisk = riskOf(r.id)
          const recommended = r.id === risk?.recommended_route_id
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
                <div className="flex items-baseline justify-between gap-3">
                  <span className="flex items-center gap-2 text-[15px] font-semibold">
                    Route {r.id}
                    {recommended && (
                      <span className="rounded-sm bg-accent px-1.5 py-0.5 text-[11px] font-semibold tracking-wide text-white uppercase">
                        Recommended
                      </span>
                    )}
                  </span>
                  <span className="text-[14px] tabular-nums text-muted">{formatMiles(r.distance_miles)}</span>
                </div>
                <div className="mt-0.5 text-[24px] leading-tight font-semibold tracking-tight tabular-nums">
                  {formatDuration(r.duration_seconds)}
                </div>
                <div className="mt-0.5 text-[13px] text-muted">
                  Arrives {formatInZone(r.arrive_at, plan.origin_time_zone)}
                </div>
                {routeRisk ? <RiskBar route={routeRisk} /> : <div className="mt-2 h-2 rounded-full bg-line" />}
                {routeRisk ? (
                  <div className="mt-1 text-[13px] text-muted tabular-nums">{riskSummary(routeRisk)}</div>
                ) : (
                  <div className="mt-1 h-[19px] w-3/4 rounded bg-line" />
                )}
                {recommended && <p className="mt-2 text-[13px] text-ink">{risk?.why}</p>}
              </button>
            </li>
          )
        })}
      </ul>
      <p className="text-[13px] text-muted">Arrival times assume continuous driving, with no rest breaks.</p>
    </section>
  )
}
