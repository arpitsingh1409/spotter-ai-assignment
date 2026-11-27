import { expect, test } from 'vitest'
import { formatDuration, formatInZone, formatMiles } from './format'

test('formatDuration shows hours and minutes', () => {
  expect(formatDuration(54600)).toBe('15h 10m')
  expect(formatDuration(1800)).toBe('30m')
})

test('formatMiles rounds and groups thousands', () => {
  expect(formatMiles(1004.2)).toBe('1,004 mi')
})

test('formatInZone shows the time in the given zone', () => {
  expect(formatInZone('2026-11-28T15:00:00Z', 'America/Denver')).toBe('Sat, Nov 28, 8:00 AM MST')
})
