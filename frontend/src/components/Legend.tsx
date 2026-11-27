import { LEVELS, LEVEL_COLOR, LEVEL_LABEL } from '../lib/colors'

export default function Legend() {
  return (
    <ul
      aria-label="Risk levels"
      className="flex flex-wrap gap-x-3 gap-y-1 rounded-md border border-line bg-card/95 px-3 py-2 text-[12px] text-ink shadow-sm"
    >
      {LEVELS.map((level) => (
        <li key={level} className="flex items-center gap-1.5">
          <span className="inline-block size-2.5 rounded-full" style={{ backgroundColor: LEVEL_COLOR[level] }} />
          {LEVEL_LABEL[level]}
        </li>
      ))}
    </ul>
  )
}
