import type { Plan } from '../api/types'
import { formatDuration, formatInZone, formatMiles } from '../lib/format'

interface Props {
  plan: Plan
  selectedId: string | null
  onSelect(id: string): void
}

export default function RouteCards({ plan, selectedId, onSelect }: Props) {
  return (
    <section aria-label="Routes" className="space-y-2">
      {plan.note && <p className="rounded-md bg-card px-3 py-2 text-[14px] text-muted">{plan.note}</p>}
      <ul className="space-y-2">
        {plan.routes.map((r) => {
          const selected = r.id === selectedId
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
                  <span className="text-[15px] font-semibold">Route {r.id}</span>
                  <span className="text-[14px] tabular-nums text-muted">{formatMiles(r.distance_miles)}</span>
                </div>
                <div className="mt-0.5 text-[24px] leading-tight font-semibold tracking-tight tabular-nums">
                  {formatDuration(r.duration_seconds)}
                </div>
                <div className="mt-0.5 text-[13px] text-muted">
                  Arrives {formatInZone(r.arrive_at, plan.origin_time_zone)}
                </div>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
