import { expect, test } from 'vitest'
import { dayLabel, defaultDeparture, departureDays, timeLabel, TIMES } from './departure'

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

test('the default departure is always one of the offered days and times', () => {
  for (const nowMs of [Date.UTC(2026, 10, 29, 3, 30), Date.UTC(2026, 11, 1, 7, 0), Date.UTC(2026, 2, 8, 6, 59)]) {
    const [day, time] = defaultDeparture(nowMs).split('T')
    expect(departureDays(nowMs)).toContain(day)
    expect(TIMES).toContain(time)
  }
})

test('TIMES is every 15 minutes of a day', () => {
  expect(TIMES).toHaveLength(96)
  expect(TIMES.slice(0, 3)).toEqual(['00:00', '00:15', '00:30'])
  expect(TIMES.at(-1)).toBe('23:45')
})

test('dayLabel and timeLabel write dates and times the US way', () => {
  expect(dayLabel('2026-11-29')).toBe('Sun, Nov 29')
  expect(timeLabel('00:00')).toBe('12:00 AM')
  expect(timeLabel('01:00')).toBe('1:00 AM')
  expect(timeLabel('12:15')).toBe('12:15 PM')
  expect(timeLabel('23:45')).toBe('11:45 PM')
})
