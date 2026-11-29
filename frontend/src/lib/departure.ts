/** The form's starting "Leave" time, like "2026-11-28T11:00": the next hour on the US Eastern clock. */
// Eastern: the mainland US clock furthest ahead, so read as any origin's clock this time has not passed yet.
export function defaultDeparture(nowMs: number): string {
  const text = new Date(nowMs + 3600_000).toLocaleString('sv-SE', { timeZone: 'America/New_York' }) // "2026-11-28 11:20:00"
  return `${text.slice(0, 10)}T${text.slice(11, 13)}:00`
}

/**
 * The days the "Leave" list offers, like "2026-11-28": from the earliest date it still is somewhere in the US to the
 * last day the server takes (it allows an hour back and MAX_DEPART_AHEAD_DAYS = 13 ahead, on the origin's clock).
 */
// Hawaii is the US clock furthest behind and Eastern the one furthest ahead; the server still checks the exact time.
export function departureDays(nowMs: number): string[] {
  const day = (ms: number, timeZone: string) => new Date(ms).toLocaleDateString('sv-SE', { timeZone })
  const last = day(nowMs + 13 * 86400_000, 'America/New_York')
  const days = [day(nowMs - 3600_000, 'Pacific/Honolulu')]
  while (days[days.length - 1] < last) {
    days.push(new Date(Date.parse(`${days[days.length - 1]}T12:00Z`) + 86400_000).toISOString().slice(0, 10))
  }
  return days
}

/** The times the "Leave" list offers, every 15 minutes: "00:00" to "23:45". */
export const TIMES = Array.from(
  { length: 96 },
  (_, i) => `${String(Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`,
)

/** "2026-11-29" as "Sun, Nov 29", the way every other date on the page is written. */
export function dayLabel(day: string): string {
  return new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${day}T12:00Z`),
  )
}

/** "13:15" as "1:15 PM". */
export function timeLabel(time: string): string {
  const hour = Number(time.slice(0, 2))
  return `${hour % 12 || 12}:${time.slice(3)} ${hour < 12 ? 'AM' : 'PM'}`
}
