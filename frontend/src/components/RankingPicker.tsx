import { useState } from 'react'
import type { RankMode } from '../api/types'
import InfoButton from './InfoButton'

const MODES: { mode: RankMode; label: string }[] = [
  { mode: 'strict', label: 'Strict' },
  { mode: 'relaxed', label: 'Relaxed' },
]

interface Props {
  value: RankMode
  onChange(mode: RankMode): void
}

/** Which of the two rankings the cards follow, with a note behind the "i" that explains both. */
export default function RankingPicker({ value, onChange }: Props) {
  const [why, setWhy] = useState(false)
  return (
    <>
      <div role="group" aria-labelledby="ranking-label">
        {/* as tall as the other picker's label, so the two rows of buttons line up */}
        <div className="mb-1 flex h-[19px] items-center gap-1.5">
          <span id="ranking-label" className="text-small font-semibold text-muted">Ranking</span>
          <InfoButton label="How routes are ranked" open={why} controls="ranking-why" onToggle={() => setWhy(!why)} />
        </div>
        <div className="inline-flex overflow-hidden rounded-md border border-line bg-card">
          {MODES.map(({ mode, label }) => (
            <button
              key={mode}
              type="button"
              aria-pressed={mode === value}
              onClick={() => onChange(mode)}
              className={`border-line px-3 py-1.5 text-small not-first:border-l ${
                mode === value ? 'bg-accent-soft font-semibold text-accent' : 'hover:bg-paper'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {why && (
        <div id="ranking-why" className="basis-full space-y-1.5 text-small text-muted">
          <p>
            Routes are ranked by fewest No Travel miles, then fewest Severe miles, then fewest High miles, then lowest
            average risk, then shortest driving time. Average risk is the route&rsquo;s levels, from Low 0 to No Travel
            4, averaged over its miles.
          </p>
          <p>
            <strong className="font-semibold text-ink">Strict</strong> follows that order exactly, so a slower route can
            win on a tiny difference in average risk.
          </p>
          <p>
            <strong className="font-semibold text-ink">Relaxed</strong> counts average risks within 0.10 of the calmest
            route as equal, and the fastest of those routes wins. 0.10 is about one mile in ten being one level worse.
          </p>
        </div>
      )}
    </>
  )
}
