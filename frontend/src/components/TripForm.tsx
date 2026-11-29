import { useState } from 'react'
import type { Place, Plan, TripInput } from '../api/types'
import { dayLabel, defaultDeparture, departureDays, timeLabel, TIMES } from '../lib/departure'
import { parseLb, wholeTruckLine } from '../lib/format'
import PlaceInput from './PlaceInput'

const fieldLabel = 'mb-1 block text-small font-semibold text-muted'
const field =
  'w-full min-w-0 rounded-md border border-line bg-card px-3 py-2 text-body tabular-nums focus:border-accent focus:outline-none focus-visible:outline-none focus:ring-2 focus:ring-accent/30'
const hint = 'mt-1 text-small text-muted'

function WeightBox({ id, label, value, onChange }: { id: string; label: string; value: string; onChange(v: string): void }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className={fieldLabel}>{label}</label>
      <div className="relative w-40 max-w-full">
        <input
          id={id}
          inputMode="numeric"
          required
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-describedby="whole-truck"
          className={`${field} pr-9`}
        />
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-small text-muted">lb</span>
      </div>
    </div>
  )
}

/** A list box that looks like the other fields: the day and the time of leaving. */
function Pick({ label, value, options, text, onChange, className }: {
  label: string
  value: string
  options: string[]
  text(option: string): string
  onChange(v: string): void
  className: string
}) {
  return (
    <div className={`relative min-w-0 ${className}`}>
      <select
        aria-label={label}
        aria-describedby="leave-hint"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${field} cursor-pointer appearance-none truncate pr-9`}
      >
        {options.map((o) => (
          <option key={o} value={o}>{text(o)}</option>
        ))}
      </select>
      <svg
        viewBox="0 0 16 16"
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted"
        fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
      >
        <path d="m4 6 4 4 4-4" />
      </svg>
    </div>
  )
}

interface Props {
  onSubmit(input: TripInput): void
  loading: boolean
  /** The plan on screen, if any, to show the server's whole-truck weight. */
  plan?: Plan
}

export default function TripForm({ onSubmit, loading, plan }: Props) {
  const [origin, setOrigin] = useState<Place | null>(null)
  const [destination, setDestination] = useState<Place | null>(null)
  const [departAt, setDepartAt] = useState(() => defaultDeparture(Date.now()))
  const [days] = useState(() => departureDays(Date.now()))
  const [day, time] = departAt.split('T')
  const [load, setLoad] = useState('38,000')
  const [truck, setTruck] = useState('35,000')
  const [missing, setMissing] = useState(false)
  const [why, setWhy] = useState(false) // the note behind the small "i" beside the whole-truck line
  // The weights of the last search, to tell whether the plan on screen is for the boxes as they are now.
  const [sent, setSent] = useState<{ load: number; truck: number } | null>(null)

  const loadLb = parseLb(load)
  const truckLb = parseLb(truck)
  const planMatches = plan && sent && sent.load === loadLb && sent.truck === truckLb
  const weightLine = wholeTruckLine(loadLb, truckLb, planMatches ? plan : undefined)

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!origin || !destination) return setMissing(true)
    setMissing(false)
    setSent({ load: loadLb, truck: truckLb })
    // An empty or non-numeric box is NaN, sent as null in JSON, so the server answers with its sentence instead of 0.
    onSubmit({ origin, destination, depart_at: departAt, load_lb: loadLb, truck_lb: truckLb })
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <PlaceInput label="From" value={origin} onChange={setOrigin} />
      <PlaceInput label="To" value={destination} onChange={setDestination} />
      <fieldset className="min-w-0">
        <legend className={fieldLabel}>Leave</legend>
        <div className="flex gap-2">
          <Pick
            label="Departure day"
            value={day}
            options={days}
            text={dayLabel}
            onChange={(d) => setDepartAt(`${d}T${time}`)}
            className="flex-1"
          />
          <Pick
            label="Departure time"
            value={time}
            options={TIMES}
            text={timeLabel}
            onChange={(t) => setDepartAt(`${day}T${t}`)}
            className="w-[7.5rem]"
          />
        </div>
        <p id="leave-hint" className={hint}>
          <span className="block">Origin&rsquo;s local time, like all times on this page.</span>
          <span className="block">Prefilled with the next full hour, US Eastern.</span>
        </p>
      </fieldset>
      <div className="space-y-3">
        <WeightBox id="load" label="Load" value={load} onChange={setLoad} />
        <WeightBox id="truck" label="Empty truck and trailer" value={truck} onChange={setTruck} />
        <div className={`${hint} flex items-center gap-1.5`}>
          <p id="whole-truck" aria-live="polite" className="tabular-nums">
            {weightLine}
          </p>
          {weightLine && (
            <button
              type="button"
              aria-label="Why the whole truck's weight is shown"
              aria-expanded={why}
              aria-controls="whole-truck-why"
              onClick={() => setWhy(!why)}
              className="inline-flex size-5 shrink-0 items-center justify-center rounded-full border border-muted text-tiny leading-none font-semibold text-muted hover:border-ink hover:text-ink"
            >
              i
            </button>
          )}
        </div>
        {why && weightLine && (
          <p id="whole-truck-why" className={hint}>
            TomTom, the route service, needs the whole truck's weight so it can pick roads a truck that heavy may use.
            The risk rules use the load only.
          </p>
        )}
      </div>
      {missing && (
        <p className="text-small text-ink" role="alert">Pick a place from the list for both From and To.</p>
      )}
      <button
        type="submit"
        disabled={loading}
        className="w-full rounded-md bg-accent px-4 py-2.5 text-body font-semibold text-on-accent transition-colors hover:bg-accent/90 disabled:cursor-progress disabled:opacity-70"
      >
        {loading ? 'Finding routes…' : 'Find safest route'}
      </button>
    </form>
  )
}
