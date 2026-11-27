/**
 * How far along the route the truck is at `timeMs`, read between the checkpoints' arrival times.
 * Before leaving it is at the first checkpoint; after the last one it has arrived, so null.
 */
export function mileAtTime(checkpoints: { mile: number; eta: string }[], timeMs: number): number | null {
  const times = checkpoints.map((c) => Date.parse(c.eta))
  const i = times.findIndex((t) => t >= timeMs)
  if (i === -1) return null
  if (i === 0) return checkpoints[0].mile
  const share = (timeMs - times[i - 1]) / (times[i] - times[i - 1])
  return checkpoints[i - 1].mile + share * (checkpoints[i].mile - checkpoints[i - 1].mile)
}
