type Point = [number, number]

/** The point `mile` miles along the line; before the start or past the end it stays at that end. */
export function pointAtMile(geometry: Point[], miles: number[], mile: number): Point {
  const i = miles.findIndex((m) => m >= mile)
  if (i === 0) return geometry[0]
  if (i === -1) return geometry[geometry.length - 1]
  const t = (mile - miles[i - 1]) / (miles[i] - miles[i - 1])
  const [a, b] = [geometry[i - 1], geometry[i]]
  return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]
}

/** The part of the line from mile `from` to mile `to`. */
export function sliceLine(geometry: Point[], miles: number[], from: number, to: number): Point[] {
  const inside = geometry.filter((_, i) => miles[i] > from && miles[i] < to)
  return [pointAtMile(geometry, miles, from), ...inside, pointAtMile(geometry, miles, to)]
}
