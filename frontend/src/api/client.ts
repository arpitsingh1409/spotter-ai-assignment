import type { Heatmap, Place, Plan, Risk, TripInput } from './types'

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(url, init)
  } catch {
    throw new ApiError('Could not reach the server. Check your connection.', 0)
  }
  const body = await res.json().catch(() => null)
  if (res.ok && body !== null) return body as T
  throw new ApiError(
    typeof body?.error === 'string' ? body.error : 'Something went wrong. Please try again.',
    res.status,
  )
}

export function suggestPlaces(q: string, signal?: AbortSignal): Promise<Place[]> {
  return request(`/api/places?q=${encodeURIComponent(q)}`, { signal })
}

export function createPlan({ origin, destination, depart_at, load_lb, truck_lb }: TripInput): Promise<Plan> {
  return request('/api/plans', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      origin: { lat: origin.lat, lon: origin.lon },
      destination: { lat: destination.lat, lon: destination.lon },
      depart_at,
      load_lb,
      truck_lb,
    }),
  })
}

export function getRisk(planId: string, interval: number): Promise<Risk> {
  return request(`/api/plans/${encodeURIComponent(planId)}/risk?interval_miles=${interval}`)
}

export function getHeatmap(planId: string): Promise<Heatmap> {
  return request(`/api/plans/${encodeURIComponent(planId)}/heatmap`)
}
