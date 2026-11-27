const CHOICES = [10, 25, 50]

interface Props {
  value: number
  allowed: number[]
  onChange(n: number): void
}

export default function IntervalPicker({ value, allowed, onChange }: Props) {
  const someBlocked = CHOICES.some((n) => !allowed.includes(n))
  return (
    <fieldset>
      <legend className="mb-1 block text-[13px] font-semibold text-muted">Check the weather every</legend>
      <div className="inline-flex overflow-hidden rounded-md border border-line bg-card">
        {CHOICES.map((n) => {
          const ok = allowed.includes(n)
          return (
            <button
              key={n}
              type="button"
              aria-pressed={n === value}
              disabled={!ok}
              title={ok ? undefined : 'Not available for a trip this long on the free weather service.'}
              onClick={() => onChange(n)}
              className={`border-line px-3 py-1.5 text-[14px] tabular-nums not-first:border-l ${
                n === value ? 'bg-accent-soft font-semibold text-accent' : 'hover:bg-paper'
              } disabled:cursor-not-allowed disabled:text-muted/50 disabled:hover:bg-card`}
            >
              {n} mi
            </button>
          )
        })}
      </div>
      {someBlocked && (
        <p className="mt-1 text-[13px] text-muted">Not available for a trip this long on the free weather service.</p>
      )}
    </fieldset>
  )
}
