import type { Level } from '../api/types'
import type { Theme } from './theme'

export const LEVELS: Level[] = ['low', 'moderate', 'high', 'severe', 'no_travel']

// The dark set is a little lighter and softer so it reads on the dark map without glaring.
const LEVEL_COLOR: Record<Theme, Record<Level, string>> = {
  light: { low: '#2f9e5f', moderate: '#d9a800', high: '#e8711c', severe: '#cf2f3a', no_travel: '#6a3aa8' },
  dark: { low: '#45b277', moderate: '#e2b83c', high: '#ee8c45', severe: '#e85d66', no_travel: '#b57be0' },
}

export function levelColor(level: Level, theme: Theme): string {
  return LEVEL_COLOR[theme][level]
}

export const LEVEL_LABEL: Record<Level, string> = {
  low: 'Low',
  moderate: 'Moderate',
  high: 'High',
  severe: 'Severe',
  no_travel: 'No Travel',
}

/**
 * Map colours that are not risk: `grey` for route lines before their risk is known, `casing` for the halo under the
 * lines and the ring round dots, `truck` for the truck markers (and the debug grid).
 */
export const MAP_INK: Record<Theme, { grey: string; casing: string; truck: string }> = {
  light: { grey: '#7d8794', casing: '#ffffff', truck: '#17202b' },
  dark: { grey: '#6f7b89', casing: '#1a2129', truck: '#eef2f6' },
}
