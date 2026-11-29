import { expect, test } from 'vitest'
import type { RouteRisk } from '../api/types'
import { formatDuration, formatInZone, formatMiles, riskSummary, wholeTruckLine } from './format'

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

const route = (no_travel: number, severe: number, high: number, average_risk: number): RouteRisk => ({
  id: 'A', checkpoints: [], stretches: [], rank: 1, average_risk,
  miles_by_level: { low: 100, moderate: 0, high, severe, no_travel },
})

test('riskSummary shows the miles and average the server sent', () => {
  expect(riskSummary(route(0, 0, 54, 0.26))).toBe('Severe 0 mi · High 54 mi · Average risk 0.26')
  expect(riskSummary(route(12, 3.5, 0, 1.2))).toBe('No Travel 12 mi · Severe 3.5 mi · High 0 mi · Average risk 1.20')
})

test('wholeTruckLine adds the two boxes before a search', () => {
  expect(wholeTruckLine(38000, 35000)).toBe('Whole truck: 73,000 lb (load plus empty truck).')
  expect(wholeTruckLine(NaN, 35000)).toBeNull()
})

test('wholeTruckLine shows the server weight once a plan is on screen, and the limit when capped', () => {
  expect(wholeTruckLine(38000, 35000, { truck_weight_lb: 73000, truck_weight_capped: false })).toBe(
    'Whole truck: 73,000 lb (load plus empty truck).',
  )
  expect(wholeTruckLine(60000, 35000, { truck_weight_lb: 80000, truck_weight_capped: true })).toBe(
    'Whole truck: 80,000 lb, the US legal limit.',
  )
})
