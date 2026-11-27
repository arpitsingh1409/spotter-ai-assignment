import { useQuery } from '@tanstack/react-query'
import { useEffect, useId, useState } from 'react'
import { suggestPlaces } from '../api/client'
import type { Place } from '../api/types'

interface Props {
  label: string
  value: Place | null
  onChange(place: Place | null): void
}

export default function PlaceInput({ label, value, onChange }: Props) {
  const id = useId()
  const [text, setText] = useState(value?.label ?? '')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)

  // Ask only 300 ms after the last keystroke.
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim().toLowerCase()), 300)
    return () => clearTimeout(t)
  }, [text])

  const suggestions = useQuery({
    queryKey: ['places', q],
    queryFn: ({ signal }) => suggestPlaces(q, signal),
    enabled: value === null && q.length >= 3,
    placeholderData: (previous) => previous, // keep the last list on screen while the next one loads
  })
  const options = value === null && q.length >= 3 ? (suggestions.data ?? []) : []
  const showList = open && value === null && q.length >= 3 && !suggestions.isPending

  function pick(place: Place) {
    setText(place.label)
    setOpen(false)
    onChange(place)
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!showList || options.length === 0) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const step = e.key === 'ArrowDown' ? 1 : -1
      setActive((i) => (i + step + options.length) % options.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      pick(options[Math.min(active, options.length - 1)])
    } else if (e.key === 'Escape') {
      setOpen(false)
    }
  }

  return (
    <div className="relative">
      <label id={`${id}-label`} htmlFor={id} className="mb-1 block text-[13px] font-semibold text-muted">{label}</label>
      <input
        id={id}
        role="combobox"
        aria-labelledby={`${id}-label`}
        aria-expanded={showList}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={showList && options.length ? `${id}-${active}` : undefined}
        autoComplete="off"
        placeholder="City or address"
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setOpen(true)
          setActive(0)
          if (value) {
            onChange(null) // a place counts only once picked from the list
            setQ('') // drop the picked label so it is not looked up again
          }
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        className="w-full min-w-0 rounded-md border border-line bg-card px-3 py-2 text-[15px] placeholder:text-muted/70 focus:border-accent focus:outline-none focus-visible:outline-none focus:ring-2 focus:ring-accent/25"
      />
      {showList && (
        <ul
          id={`${id}-list`}
          role="listbox"
          className="absolute z-20 mt-1 w-full overflow-hidden rounded-md border border-line bg-card py-1 shadow-lg shadow-ink/10"
        >
          {suggestions.isError && <li className="px-3 py-2 text-[14px] text-muted">{suggestions.error.message}</li>}
          {suggestions.isSuccess && options.length === 0 && (
            <li className="px-3 py-2 text-[14px] text-muted">No places match. Try a city name.</li>
          )}
          {options.map((p, i) => (
            <li
              key={`${p.label}-${p.lat}-${p.lon}`}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault() // keep focus so blur does not close the list first
                pick(p)
              }}
              onMouseEnter={() => setActive(i)}
              className={`cursor-pointer px-3 py-2 text-[15px] ${i === active ? 'bg-accent-soft text-accent' : ''}`}
            >
              {p.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
