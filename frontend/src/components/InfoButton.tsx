interface Props {
  /** What the note explains, for screen readers. */
  label: string
  open: boolean
  /** The id of the note this button shows and hides. */
  controls: string
  onToggle(): void
}

/** The small round "i" that shows and hides a short note beside it. */
export default function InfoButton({ label, open, controls, onToggle }: Props) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-expanded={open}
      aria-controls={controls}
      onClick={onToggle}
      className="inline-flex size-5 shrink-0 items-center justify-center rounded-full border border-muted text-tiny leading-none font-semibold text-muted hover:border-ink hover:text-ink"
    >
      i
    </button>
  )
}
