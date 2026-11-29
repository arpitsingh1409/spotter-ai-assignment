import type { Heatmap } from '../api/types'
import { formatInZone } from '../lib/format'

interface Props {
  heatmap?: Heatmap
  loading: boolean
  timeZone: string
  hour: number
  onChange(hour: number): void
}

const MARKS = [0, 12, 24, 36, 48]

/** Hours after leaving, 0 to 48, with marks every 12 hours. Disabled until the weather map has arrived. */
export default function ForecastSlider({ heatmap, loading, timeZone, hour, onChange }: Props) {
  const label = heatmap
    ? `${formatInZone(heatmap.hours[hour], timeZone)} (+${hour}h)`
    : loading
      ? 'Loading the weather along the way.'
      : 'The weather map is not available.'
  return (
    <div className="border-t border-line bg-card px-4 pt-2 pb-2.5 text-small">
      <div className="flex items-start gap-4">
        <label htmlFor="forecast-hour" className="shrink-0 pt-0.5 font-semibold text-muted">
          Forecast
        </label>
        <div className="min-w-0 flex-1">
          <input
            id="forecast-hour"
            type="range"
            min={0}
            max={48}
            step={1}
            value={hour}
            list="forecast-marks"
            disabled={!heatmap}
            aria-valuetext={label}
            onChange={(e) => onChange(Number(e.target.value))}
            className="block w-full accent-accent disabled:cursor-not-allowed disabled:opacity-50"
          />
          <datalist id="forecast-marks">
            {MARKS.map((h) => (
              <option key={h} value={h} />
            ))}
          </datalist>
          {/* Each mark sits under the thumb's centre for that hour: the thumb travels the width less its own (about 16px). */}
          <div aria-hidden="true" className="relative mt-0.5 h-4 text-tiny tabular-nums text-muted">
            {MARKS.map((h) => (
              <span
                key={h}
                className="absolute top-0 -translate-x-1/2"
                style={{ left: `calc(8px + ${h / 48} * (100% - 16px))` }}
              >
                {h}h
              </span>
            ))}
          </div>
        </div>
      </div>
      <output htmlFor="forecast-hour" className="mt-0.5 block text-center tabular-nums text-ink">
        {label}
      </output>
    </div>
  )
}
