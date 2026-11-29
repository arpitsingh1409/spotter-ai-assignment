export type Theme = 'light' | 'dark'

/** The key the choice is kept under in the browser; index.html reads the same key before the page paints. */
export const THEME_KEY = 'theme'

/** A stored choice wins; with none (or an unknown one) the page follows the device. */
export function resolveTheme(stored: string | null, prefersDark: boolean): Theme {
  if (stored === 'light' || stored === 'dark') return stored
  return prefersDark ? 'dark' : 'light'
}

export const MAP_STYLE: Record<Theme, string> = {
  light: 'https://tiles.openfreemap.org/styles/positron',
  dark: 'https://tiles.openfreemap.org/styles/dark',
}
