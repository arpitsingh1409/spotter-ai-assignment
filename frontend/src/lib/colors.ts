import type { Level } from '../api/types'

export const LEVELS: Level[] = ['low', 'moderate', 'high', 'severe', 'no_travel']

// Keep in step with the --risk-* variables in index.css.
export const LEVEL_COLOR: Record<Level, string> = {
  low: '#2f9e5f',
  moderate: '#d9a800',
  high: '#e8711c',
  severe: '#cf2f3a',
  no_travel: '#6a3aa8',
}

export const LEVEL_LABEL: Record<Level, string> = {
  low: 'Low',
  moderate: 'Moderate',
  high: 'High',
  severe: 'Severe',
  no_travel: 'No Travel',
}

/** Route lines before their risk is known. */
export const ROUTE_GREY = '#7d8794'
/** The route the user has picked, drawn under the line as a halo. */
export const ROUTE_CASING = '#ffffff'
