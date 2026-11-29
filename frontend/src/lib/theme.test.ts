import { expect, test } from 'vitest'
import { LEVELS, levelColor } from './colors'
import { resolveTheme } from './theme'

test('a stored choice wins; with none, the device decides; an unknown value is ignored', () => {
  expect(resolveTheme('dark', false)).toBe('dark')
  expect(resolveTheme('light', true)).toBe('light')
  expect(resolveTheme(null, true)).toBe('dark') // nothing stored: follow the device
  expect(resolveTheme(null, false)).toBe('light')
  expect(resolveTheme('purple', true)).toBe('dark') // an unknown stored value is ignored
})

test('every level has a colour in both themes, and all ten are valid CSS colours', () => {
  // Six-digit hex: valid CSS, and the form the weather picture reads its tint from.
  const all = (['light', 'dark'] as const).flatMap((theme) => LEVELS.map((level) => levelColor(level, theme)))
  expect(all).toHaveLength(10)
  for (const c of all) expect(c).toMatch(/^#[0-9a-f]{6}$/i)
  expect(new Set(all).size).toBe(10)
})
