import type { RouteRisk } from '../api/types'

/** The server's numbers for one route, like "Severe 0 mi · High 54 mi · Average risk 0.26". */
export function riskSummary(route: RouteRisk): string {
  const m = route.miles_by_level // already one decimal; String() drops a trailing ".0"
  const noTravel = m.no_travel > 0 ? `No Travel ${m.no_travel} mi · ` : ''
  return `${noTravel}Severe ${m.severe} mi · High ${m.high} mi · Average risk ${route.average_risk.toFixed(2)}`
}

export function formatDuration(seconds: number): string {
  const total = Math.round(seconds / 60)
  const h = Math.floor(total / 60)
  const m = total % 60
  return h ? `${h}h ${m}m` : `${m}m`
}

export function formatMiles(miles: number): string {
  return `${Math.round(miles).toLocaleString('en-US')} mi`
}

export function formatInZone(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short', month: 'short', day: 'numeric',
    hour: 'numeric', minute: '2-digit', timeZone, timeZoneName: 'short',
  })
    .format(new Date(iso))
    .replace(/[\u202f\u00a0]/g, ' ') // some engines put a narrow no-break space before AM/PM
}

/** "12,345" or "12345" as a number; an empty or non-numeric box is NaN, which is sent as null. */
export function parseLb(text: string): number {
  const digits = text.replace(/[,\s]/g, '')
  return digits === '' ? NaN : Number(digits)
}

/**
 * The line under the weight boxes. Before a search it adds the two boxes; once a plan for these boxes is on screen it
 * shows the server's weight, which the server caps at the legal limit.
 */
export function wholeTruckLine(
  loadLb: number,
  truckLb: number,
  plan?: { truck_weight_lb: number; truck_weight_capped: boolean },
): string | null {
  const lb = (n: number) => `${n.toLocaleString('en-US')} lb`
  if (plan) {
    return plan.truck_weight_capped
      ? `Whole truck: ${lb(plan.truck_weight_lb)}, the US legal limit.`
      : `Whole truck: ${lb(plan.truck_weight_lb)} (load plus empty truck).`
  }
  return Number.isFinite(loadLb) && Number.isFinite(truckLb) ? `Whole truck: ${lb(loadLb + truckLb)} (load plus empty truck).` : null
}
