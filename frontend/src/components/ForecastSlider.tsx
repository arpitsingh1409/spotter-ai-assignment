import type { Heatmap } from '../api/types'
import { formatInZone } from '../lib/format'

interface Props {
  heatmap?: Heatmap
  loading: boolean
  timeZone: string
  hour: number
  onChange(hour: number): void
}

/** Hours after leaving, 0 to 48. Disabled until the weather map has arrived. */
export default function ForecastSlider({ heatmap, loading, timeZone, hour, onChange }: Props) {
  const label = heatmap
    ? `${formatInZone(heatmap.hours[hour], timeZone)} (+${hour}h)`
    : loading
      ? 'Loading the weather along the way.'
      : 'The weather map is not available.'
  return (
    <div className="border-t border-line bg-card px-4 py-2 text-[13px]">
      <div className="flex items-center gap-3">
        <label htmlFor="forecast-hour" className="shrink-0 font-semibold text-muted">
          Forecast
        </label>
        <span className="tabular-nums text-muted">0h</span>
        <input
          id="forecast-hour"
          type="range"
          min={0}
          max={48}
          step={1}
          value={hour}
          disabled={!heatmap}
          aria-valuetext={label}
          onChange={(e) => onChange(Number(e.target.value))}
          className="min-w-0 flex-1 accent-accent disabled:cursor-not-allowed disabled:opacity-50"
        />
        <span className="tabular-nums text-muted">48h</span>
      </div>
      <output htmlFor="forecast-hour" className="block text-center tabular-nums text-ink">
        {label}
      </output>
    </div>
  )
}
