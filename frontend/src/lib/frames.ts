export type Rgba = [number, number, number, number]

/**
 * One hour's picture, one pixel per grid square (RGBA, row 0 first). `frame` has one digit per listed square, the
 * server's level number, which picks its colour from `palette`. Squares not listed stay see-through.
 */
export function paintFrame(cols: number, rows: number, cells: number[], frame: string, palette: Rgba[]): Uint8ClampedArray<ArrayBuffer> {
  const pixels = new Uint8ClampedArray(cols * rows * 4)
  cells.forEach((cell, i) => pixels.set(palette[Number(frame[i])], cell * 4))
  return pixels
}
