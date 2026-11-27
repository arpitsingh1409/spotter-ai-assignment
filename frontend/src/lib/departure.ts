/** The form's starting "Leave" time, like "2026-11-28T11:00": the next hour on the US Eastern clock. */
// Eastern: the mainland US clock furthest ahead, so read as any origin's clock this time has not passed yet.
export function defaultDeparture(nowMs: number): string {
  const text = new Date(nowMs + 3600_000).toLocaleString('sv-SE', { timeZone: 'America/New_York' }) // "2026-11-28 11:20:00"
  return `${text.slice(0, 10)}T${text.slice(11, 13)}:00`
}
