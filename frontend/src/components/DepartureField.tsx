import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { addDays, clock12, clock24, dayLabel, longDayLabel, monthDays, monthLabel, timeLabel } from '../lib/departure'
import { field, fieldLabel, hint as hintClass } from './styles'

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
const HOURS = ['12', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11']
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'))
const ARROW_DAYS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
// "aria-disabled", not "disabled": a button that is switched off while it holds the keyboard would drop it, and the
// calendar closes when the keyboard leaves it.
const navButton =
  'grid size-8 cursor-pointer place-items-center rounded-md text-muted hover:bg-paper hover:text-ink aria-disabled:cursor-default aria-disabled:opacity-35 aria-disabled:hover:bg-transparent aria-disabled:hover:text-muted'

/** A small list box for one part of the time. */
function Part({ label, value, options, onChange }: {
  label: string
  value: string
  options: string[]
  onChange(v: string): void
}) {
  return (
    <div className="relative">
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="cursor-pointer appearance-none rounded-md border border-line bg-card py-1.5 pr-7 pl-2.5 text-small tabular-nums focus:border-accent focus:outline-none focus-visible:outline-none focus:ring-2 focus:ring-accent/30"
      >
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
      <svg viewBox="0 0 16 16" className="pointer-events-none absolute top-1/2 right-2 size-3.5 -translate-y-1/2 text-muted" {...stroke} aria-hidden="true">
        <path d="m4 6 4 4 4-4" />
      </svg>
    </div>
  )
}

interface Props {
  label: string
  /** Like "2026-11-29T01:00": a day and a 24-hour time. */
  value: string
  onChange(value: string): void
  /** The days that may be picked, first to last. */
  days: string[]
  /** The note under the box. */
  hint: ReactNode
}

/** The day and time of leaving: a box that opens a calendar with the time under it. */
export default function DepartureField({ label, value, onChange, days, hint }: Props) {
  const id = useId()
  const [day, time] = value.split('T')
  const { hour, minute, pm } = clock12(time)
  const [open, setOpen] = useState(false)
  const [month, setMonth] = useState(day.slice(0, 7)) // the month on show, like "2026-11"
  const box = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const wanted = useRef<string | null>(null) // a day to put the keyboard on once it is drawn

  useEffect(() => {
    if (!wanted.current) return
    panel.current?.querySelector<HTMLElement>(`[data-day="${wanted.current}"]`)?.focus()
    wanted.current = null
  })

  const allowed = (d: string) => d >= days[0] && d <= days[days.length - 1]
  const hasEarlier = month > days[0].slice(0, 7)
  const hasLater = month < days[days.length - 1].slice(0, 7)
  const shown = monthDays(month)
  const tabStop = shown.includes(day) ? day : shown.find(allowed) // the one day the Tab key lands on
  const setTime = (h: string, m: string, p: boolean) => onChange(`${day}T${clock24(Number(h), m, p)}`)

  function toggle() {
    if (!open) {
      setMonth(day.slice(0, 7))
      wanted.current = day
    }
    setOpen(!open)
  }

  function close() {
    setOpen(false)
    box.current?.focus()
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!open) return
    if (e.key === 'Escape') return close()
    const from = (e.target as HTMLElement).dataset.day
    const step = ARROW_DAYS[e.key]
    if (!from || !step) return
    e.preventDefault()
    const to = addDays(from, step)
    if (!allowed(to)) return
    const cell = panel.current?.querySelector<HTMLElement>(`[data-day="${to}"]`)
    if (cell) return cell.focus()
    wanted.current = to // on another page of the calendar: turn to it, then focus
    setMonth(to.slice(0, 7))
  }

  return (
    <div
      className="relative min-w-0"
      onKeyDown={onKeyDown}
      // Closes when the keyboard or a click moves outside the box and its calendar.
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false)
      }}
    >
      <label id={`${id}-label`} htmlFor={id} className={fieldLabel}>{label}</label>
      <button
        ref={box}
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-labelledby={`${id}-label ${id}-value`}
        aria-describedby={`${id}-hint`}
        onClick={toggle}
        className={`${field} flex cursor-pointer items-center justify-between gap-2 text-left ${open ? 'border-accent ring-2 ring-accent/30' : ''}`}
      >
        <span id={`${id}-value`}>{dayLabel(day)}, {timeLabel(time)}</span>
        <svg viewBox="0 0 16 16" className="size-4 shrink-0 text-muted" {...stroke} aria-hidden="true">
          <rect x="2" y="3" width="12" height="11" rx="2" />
          <path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3" />
        </svg>
      </button>
      {open && (
        <div
          ref={panel}
          role="dialog"
          aria-label="Choose the day and time of leaving"
          tabIndex={-1} // so a click on the calendar's own background keeps the keyboard inside it
          className="absolute inset-x-0 z-20 mt-1 animate-pop-in rounded-lg border border-line bg-card p-3 shadow-lg shadow-ink/10 outline-none"
        >
          <div className="flex items-center justify-between">
            <p aria-live="polite" className="pl-1.5 text-body font-semibold">{monthLabel(month)}</p>
            <div className="flex">
              <button
                type="button"
                aria-label="Previous month"
                aria-disabled={!hasEarlier || undefined}
                onClick={() => hasEarlier && setMonth(addDays(`${month}-01`, -1).slice(0, 7))}
                className={navButton}
              >
                <svg viewBox="0 0 16 16" className="size-4" {...stroke} aria-hidden="true"><path d="m10 4-4 4 4 4" /></svg>
              </button>
              <button
                type="button"
                aria-label="Next month"
                aria-disabled={!hasLater || undefined}
                onClick={() => hasLater && setMonth(addDays(`${month}-28`, 4).slice(0, 7))}
                className={navButton}
              >
                <svg viewBox="0 0 16 16" className="size-4" {...stroke} aria-hidden="true"><path d="m6 4 4 4-4 4" /></svg>
              </button>
            </div>
          </div>
          <div aria-hidden="true" className="mt-2 grid grid-cols-7 text-center text-tiny font-semibold text-muted">
            {WEEKDAYS.map((w) => (
              <span key={w}>{w}</span>
            ))}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-y-0.5">
            {shown.map((d) => {
              const ok = allowed(d)
              return (
                <button
                  key={d}
                  type="button"
                  data-day={d}
                  tabIndex={d === tabStop ? 0 : -1}
                  aria-label={longDayLabel(d)}
                  aria-pressed={d === day}
                  aria-disabled={!ok || undefined}
                  onClick={() => ok && onChange(`${d}T${time}`)}
                  className={`mx-auto grid size-9 place-items-center rounded-full text-small tabular-nums transition-colors ${
                    d === day
                      ? 'bg-accent font-semibold text-on-accent'
                      : ok
                        ? `cursor-pointer hover:bg-accent-soft hover:text-accent ${d.startsWith(month) ? '' : 'text-muted'}`
                        : 'cursor-default text-muted/35'
                  }`}
                >
                  {Number(d.slice(8))}
                </button>
              )
            })}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-1.5 gap-y-2 border-t border-line pt-3">
            <span className="mr-1 text-small font-semibold text-muted">Time</span>
            <Part label="Hour" value={String(hour)} options={HOURS} onChange={(h) => setTime(h, minute, pm)} />
            <span aria-hidden="true" className="text-muted">:</span>
            <Part label="Minute" value={minute} options={MINUTES} onChange={(m) => setTime(String(hour), m, pm)} />
            <Part label="AM or PM" value={pm ? 'PM' : 'AM'} options={['AM', 'PM']} onChange={(p) => setTime(String(hour), minute, p === 'PM')} />
            <button
              type="button"
              onClick={close}
              className="ml-auto rounded-md bg-accent px-3 py-1.5 text-small font-semibold text-on-accent transition-colors hover:bg-accent/90"
            >
              Done
            </button>
          </div>
        </div>
      )}
      <p id={`${id}-hint`} className={hintClass}>{hint}</p>
    </div>
  )
}
