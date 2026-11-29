import { expect, test } from 'vitest'
import {
  addDays, clock12, clock24, dayLabel, defaultDeparture, departureDays, longDayLabel, monthDays, monthLabel, timeLabel,
} from './departure'

test('defaultDeparture is the next hour on the US Eastern clock', () => {
  expect(defaultDeparture(Date.UTC(2026, 10, 28, 15, 20))).toBe('2026-11-28T11:00') // 10:20 AM in New York
})

test('defaultDeparture uses the Eastern date, not the UTC date', () => {
  expect(defaultDeparture(Date.UTC(2026, 10, 29, 3, 30))).toBe('2026-11-28T23:00') // 10:30 PM Nov 28 in New York
})

test('departureDays runs from the date in Hawaii an hour ago to the Eastern date 13 days ahead', () => {
  // 03:30 UTC on Nov 29: still Nov 28 in Hawaii (5:30 PM) and in New York (10:30 PM)
  const days = departureDays(Date.UTC(2026, 10, 29, 3, 30))
  expect(days[0]).toBe('2026-11-28')
  expect(days.at(-1)).toBe('2026-12-11')
  expect(days).toHaveLength(14)
})

test('departureDays keeps yesterday while it is still yesterday in Hawaii, across a month end', () => {
  // 07:00 UTC on Dec 1: 2 AM Dec 1 in New York, 9 PM Nov 30 in Hawaii
  const days = departureDays(Date.UTC(2026, 11, 1, 7, 0))
  expect(days.slice(0, 2)).toEqual(['2026-11-30', '2026-12-01'])
  expect(days.at(-1)).toBe('2026-12-14')
})

test('the default departure is always one of the offered days', () => {
  for (const nowMs of [Date.UTC(2026, 10, 29, 3, 30), Date.UTC(2026, 11, 1, 7, 0), Date.UTC(2026, 2, 8, 6, 59)]) {
    expect(departureDays(nowMs)).toContain(defaultDeparture(nowMs).slice(0, 10))
  }
})

test('addDays crosses month and year ends', () => {
  expect(addDays('2026-11-29', 7)).toBe('2026-12-06')
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
})

test('monthDays is six full weeks from the Sunday on or before the 1st', () => {
  const november = monthDays('2026-11') // Nov 1, 2026 is a Sunday
  expect(november).toHaveLength(42)
  expect([november[0], november[29], november[41]]).toEqual(['2026-11-01', '2026-11-30', '2026-12-12'])
  const december = monthDays('2026-12') // Dec 1, 2026 is a Tuesday
  expect(december.slice(0, 3)).toEqual(['2026-11-29', '2026-11-30', '2026-12-01'])
})

test('clock12 and clock24 convert both ways, midnight and noon included', () => {
  expect(clock12('00:05')).toEqual({ hour: 12, minute: '05', pm: false })
  expect(clock12('12:00')).toEqual({ hour: 12, minute: '00', pm: true })
  expect(clock12('13:37')).toEqual({ hour: 1, minute: '37', pm: true })
  expect(clock24(12, '05', false)).toBe('00:05')
  expect(clock24(12, '00', true)).toBe('12:00')
  expect(clock24(1, '37', true)).toBe('13:37')
  expect(clock24(11, '59', false)).toBe('11:59')
})

test('monthLabel and longDayLabel spell the month out', () => {
  expect(monthLabel('2026-11')).toBe('November 2026')
  expect(longDayLabel('2026-11-29')).toBe('Sunday, November 29')
})

test('dayLabel and timeLabel write dates and times the US way', () => {
  expect(dayLabel('2026-11-29')).toBe('Sun, Nov 29')
  expect(timeLabel('00:00')).toBe('12:00 AM')
  expect(timeLabel('01:00')).toBe('1:00 AM')
  expect(timeLabel('12:15')).toBe('12:15 PM')
  expect(timeLabel('23:45')).toBe('11:45 PM')
})
