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
  while (days[days.length - 1] < last) days.push(addDays(days[days.length - 1], 1))
  return days
}

const noon = (day: string) => new Date(`${day}T12:00Z`) // noon UTC: the same calendar day in every time zone

/** The day `count` days after (or before) "2026-11-29". */
export function addDays(day: string, count: number): string {
  return new Date(noon(day).getTime() + count * 86400_000).toISOString().slice(0, 10)
}

/** The 42 days a calendar shows for a month like "2026-11": six full weeks from the Sunday on or before the 1st. */
export function monthDays(month: string): string[] {
  const first = `${month}-01`
  const start = addDays(first, -noon(first).getUTCDay())
  return Array.from({ length: 42 }, (_, i) => addDays(start, i))
}

const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' })

/** "2026-11" as "November 2026". */
export function monthLabel(month: string): string {
  return format({ month: 'long', year: 'numeric' }).format(noon(`${month}-15`))
}

/** "2026-11-29" as "Sunday, November 29", for screen readers. */
export function longDayLabel(day: string): string {
  return format({ weekday: 'long', month: 'long', day: 'numeric' }).format(noon(day))
}

/** "2026-11-29" as "Sun, Nov 29", the way every other date on the page is written. */
export function dayLabel(day: string): string {
  return format({ weekday: 'short', month: 'short', day: 'numeric' }).format(noon(day))
}

/** "13:05" as its 12-hour parts: hour 1, minute "05", pm. */
export function clock12(time: string): { hour: number; minute: string; pm: boolean } {
  const hour = Number(time.slice(0, 2))
  return { hour: hour % 12 || 12, minute: time.slice(3), pm: hour >= 12 }
}

/** The 12-hour parts back to "13:05". 12 AM is hour 0 and 12 PM is hour 12. */
export function clock24(hour: number, minute: string, pm: boolean): string {
  return `${String((hour % 12) + (pm ? 12 : 0)).padStart(2, '0')}:${minute}`
}

/** "13:15" as "1:15 PM". */
export function timeLabel(time: string): string {
  const { hour, minute, pm } = clock12(time)
  return `${hour}:${minute} ${pm ? 'PM' : 'AM'}`
}
