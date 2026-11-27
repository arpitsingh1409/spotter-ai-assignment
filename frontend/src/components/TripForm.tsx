import { useState } from 'react'
import type { Place, TripInput } from '../api/types'
import PlaceInput from './PlaceInput'

function nextFullHour(): string {
  const d = new Date()
  d.setHours(d.getHours() + 1, 0, 0, 0)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`
}

const fieldLabel = 'mb-1 block text-[13px] font-semibold text-muted'
const field =
  'w-full rounded-md border border-line bg-card px-3 py-2 text-[15px] tabular-nums focus:border-accent focus:outline-none focus-visible:outline-none focus:ring-2 focus:ring-accent/25'

export default function TripForm({ onSubmit, loading }: { onSubmit(input: TripInput): void; loading: boolean }) {
  const [origin, setOrigin] = useState<Place | null>(null)
  const [destination, setDestination] = useState<Place | null>(null)
  const [departAt, setDepartAt] = useState(nextFullHour)
  const [load, setLoad] = useState('38,000')
  const [missing, setMissing] = useState(false)

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!origin || !destination) return setMissing(true)
    setMissing(false)
    onSubmit({ origin, destination, depart_at: departAt, load_lb: Number(load.replace(/[,\s]/g, '')) })
  }

  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      <PlaceInput label="From" value={origin} onChange={setOrigin} />
      <PlaceInput label="To" value={destination} onChange={setDestination} />
      <div className="grid grid-cols-[1fr_8.5rem] gap-3">
        <div>
          <label htmlFor="leave" className={fieldLabel}>Leave</label>
          <input
            id="leave"
            type="datetime-local"
            required
            value={departAt}
            onChange={(e) => setDepartAt(e.target.value)}
            aria-describedby="leave-hint"
            className={field}
          />
          <p id="leave-hint" className="mt-1 text-[13px] text-muted">Time at the origin.</p>
        </div>
        <div>
          <label htmlFor="load" className={fieldLabel}>Load</label>
          <div className="relative">
            <input
              id="load"
              inputMode="numeric"
              required
              value={load}
              onChange={(e) => setLoad(e.target.value)}
              className={`${field} pr-9`}
            />
            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[14px] text-muted">lb</span>
          </div>
        </div>
      </div>
      {missing && (
        <p className="text-[14px] text-ink" role="alert">Pick a place from the list for both From and To.</p>
      )}
      <button
        type="submit"
        disabled={loading}
        className="w-full rounded-md bg-accent px-4 py-2.5 text-[15px] font-semibold text-white transition-colors hover:bg-accent/90 disabled:cursor-progress disabled:opacity-70"
      >
        {loading ? 'Finding routes…' : 'Find safest route'}
      </button>
    </form>
  )
}
