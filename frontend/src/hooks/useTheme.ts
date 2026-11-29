import { useCallback, useEffect, useState } from 'react'
import { resolveTheme, THEME_KEY, type Theme } from '../lib/theme'

// Storage can be blocked (private modes, site settings), so reading or writing the choice must never throw.
function readStored(): string | null {
  try {
    return localStorage.getItem(THEME_KEY)
  } catch {
    return null
  }
}

/** The page theme: the device's setting until the switch is used, then the remembered choice. */
export function useTheme(): { theme: Theme; toggle(): void } {
  const [theme, setTheme] = useState<Theme>(() =>
    resolveTheme(readStored(), matchMedia('(prefers-color-scheme: dark)').matches),
  )

  // index.html set the attribute before the first paint; this keeps it in step afterwards.
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  const toggle = useCallback(() => {
    setTheme((t) => {
      const next = t === 'dark' ? 'light' : 'dark'
      try {
        localStorage.setItem(THEME_KEY, next)
      } catch {
        // not remembered; the switch still works for this visit
      }
      return next
    })
  }, [])

  return { theme, toggle }
}
