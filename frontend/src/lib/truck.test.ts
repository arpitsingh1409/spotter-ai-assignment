import { describe, expect, it } from 'vitest'
import { mileAtTime } from './truck'

const cps = [
  { mile: 0, eta: '2026-11-28T15:00:00Z' },
  { mile: 50, eta: '2026-11-28T16:00:00Z' },
  { mile: 80, eta: '2026-11-28T17:00:00Z' },
]
const t = (iso: string) => Date.parse(iso)

describe('mileAtTime', () => {
  it('interpolates between the checkpoints either side', () => {
    expect(mileAtTime(cps, t('2026-11-28T15:30:00Z'))).toBe(25)
    expect(mileAtTime(cps, t('2026-11-28T16:30:00Z'))).toBe(65)
  })

  it('is at the origin before leaving', () => {
    expect(mileAtTime(cps, t('2026-11-28T14:59:00Z'))).toBe(0)
  })

  it('is null once the truck has arrived', () => {
    expect(mileAtTime(cps, t('2026-11-28T17:00:01Z'))).toBeNull()
  })
})
