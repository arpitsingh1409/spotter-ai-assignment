import { describe, expect, it } from 'vitest'
import { paintFrame } from './frames'

const palette = [[0, 160, 0, 70], [1, 1, 1, 1], [2, 2, 2, 2], [220, 38, 38, 200], [4, 4, 4, 4]] as [number, number, number, number][]

describe('paintFrame', () => {
  it('leaves squares outside the corridor see-through', () => {
    expect(Array.from(paintFrame(2, 1, [1], '3', palette))).toEqual([0, 0, 0, 0, 220, 38, 38, 200])
  })

  it('puts each listed square at row * cols + col, row 0 first', () => {
    expect(Array.from(paintFrame(2, 2, [0, 3], '03', palette))).toEqual([
      0, 160, 0, 70, 0, 0, 0, 0, 0, 0, 0, 0, 220, 38, 38, 200,
    ])
  })
})
