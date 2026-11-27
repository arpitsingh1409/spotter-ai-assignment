import { expect, test } from 'vitest'
import { defaultDeparture } from './departure'

test('defaultDeparture is the next hour on the US Eastern clock', () => {
  expect(defaultDeparture(Date.UTC(2026, 10, 28, 15, 20))).toBe('2026-11-28T11:00') // 10:20 AM in New York
})

test('defaultDeparture uses the Eastern date, not the UTC date', () => {
  expect(defaultDeparture(Date.UTC(2026, 10, 29, 3, 30))).toBe('2026-11-28T23:00') // 10:30 PM Nov 28 in New York
})
