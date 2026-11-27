import { describe, expect, it } from 'vitest'
import { pointAtMile, sliceLine } from './slice'

const line: [number, number][] = [[0, 0], [1, 0], [2, 0]]
const miles = [0, 10, 20]

describe('sliceLine', () => {
  it('cuts between vertices, keeping the ones inside', () => {
    expect(sliceLine(line, miles, 5, 15)).toEqual([[0.5, 0], [1, 0], [1.5, 0]])
  })
  it('returns the whole line for its full length', () => {
    expect(sliceLine(line, miles, 0, 20)).toEqual(line)
  })
  it('gives a two-point line for a zero-length stretch', () => {
    expect(sliceLine(line, miles, 12, 12)).toEqual([[1.2, 0], [1.2, 0]])
  })
})

describe('pointAtMile', () => {
  it('interpolates along a segment', () => {
    expect(pointAtMile(line, miles, 5)).toEqual([0.5, 0])
  })
  it('stays at the end past the end', () => {
    expect(pointAtMile(line, miles, 99)).toEqual([2, 0])
  })
})
