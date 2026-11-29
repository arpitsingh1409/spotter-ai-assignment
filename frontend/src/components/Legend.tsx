import { LEVELS, LEVEL_LABEL, levelColor } from '../lib/colors'
import type { Theme } from '../lib/theme'

export default function Legend({ theme }: { theme: Theme }) {
  return (
    <ul
      aria-label="Risk levels"
      className="flex flex-wrap gap-x-3 gap-y-1 rounded-md border border-line bg-card/95 px-3 py-2 text-tiny text-ink shadow-sm"
    >
      {LEVELS.map((level) => (
        <li key={level} className="flex items-center gap-1.5">
          <span className="inline-block size-2.5 rounded-full" style={{ backgroundColor: levelColor(level, theme) }} />
          {LEVEL_LABEL[level]}
        </li>
      ))}
    </ul>
  )
}
