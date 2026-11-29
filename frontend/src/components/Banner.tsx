/** A notice above the cards. `color` marks the edge; without it the notice is neutral. */
export default function Banner({ message, color }: { message: string; color?: string }) {
  return (
    <div
      role="alert"
      style={color ? { borderLeftColor: color } : undefined}
      className="rounded-md border border-l-4 border-line border-l-ink bg-card px-3 py-2 text-small text-ink"
    >
      {message}
    </div>
  )
}
