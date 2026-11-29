import { afterEach, expect, test, vi } from 'vitest'
import { ApiError, createPlan } from './client'

const input = {
  origin: { label: 'Denver, CO', lat: 39.7, lon: -105 },
  destination: { label: 'Chicago, IL', lat: 41.9, lon: -87.6 },
  depart_at: '2026-11-28T08:00',
  load_lb: 38000,
  truck_lb: 35000,
}

function stubFetch(impl: () => Promise<Response>) {
  vi.stubGlobal('fetch', vi.fn(impl))
}

afterEach(() => vi.unstubAllGlobals())

test('a 400 rejects with the server sentence and status', async () => {
  stubFetch(async () => Response.json({ error: 'Load must be between 0 and 80,000 lb.' }, { status: 400 }))
  const err = await createPlan(input).catch((e) => e)
  expect(err).toBeInstanceOf(ApiError)
  expect(err.message).toBe('Load must be between 0 and 80,000 lb.')
  expect(err.status).toBe(400)
})

test('a 500 with an HTML body rejects with a generic sentence', async () => {
  stubFetch(async () => new Response('<html>oops</html>', { status: 500 }))
  const err = await createPlan(input).catch((e) => e)
  expect(err).toBeInstanceOf(ApiError)
  expect(err.message).toBe('Something went wrong. Please try again.')
  expect(err.status).toBe(500)
})

test('a network failure rejects with a connection sentence', async () => {
  stubFetch(async () => { throw new TypeError('Failed to fetch') })
  const err = await createPlan(input).catch((e) => e)
  expect(err).toBeInstanceOf(ApiError)
  expect(err.message).toBe('Could not reach the server. Check your connection.')
})

test('a 200 resolves with the parsed body and sends the right request', async () => {
  const body = { plan_id: 'p1', routes: [] }
  stubFetch(async () => Response.json(body))
  await expect(createPlan(input)).resolves.toEqual(body)
  const [url, init] = vi.mocked(fetch).mock.calls[0]
  expect(url).toBe('/api/plans')
  expect(init?.method).toBe('POST')
  expect(JSON.parse(init?.body as string)).toEqual({
    origin: { lat: 39.7, lon: -105 },
    destination: { lat: 41.9, lon: -87.6 },
    depart_at: '2026-11-28T08:00',
    load_lb: 38000,
    truck_lb: 35000,
  })
})
