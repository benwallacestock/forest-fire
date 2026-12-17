import { describe, expect, it } from 'vitest'
import { personColor } from './color'

/** Relative luminance of a hex colour (WCAG). */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = Number.parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

describe('personColor', () => {
  it('gives the same name the same colour, whatever its case or spacing', () => {
    expect(personColor('Aisha Khan')).toBe(personColor('  aisha khan '))
  })

  it('gives different names different colours', () => {
    expect(personColor('Aisha Khan')).not.toBe(personColor('Tom Okafor'))
  })

  it('is always a hex colour', () => {
    for (const name of ['a', 'Sam Rivera', 'Zoë', '李雷', 'x'.repeat(200)]) {
      expect(personColor(name)).toMatch(/^#[0-9a-f]{6}$/)
    }
  })

  it('keeps every colour about as light as the rest, and dark enough for white text', () => {
    const lums = Array.from({ length: 360 }, (_, i) => luminance(personColor(`person ${i}`)))
    // White on the colour: contrast = 1.05 / (L + 0.05).
    for (const l of lums) expect(1.05 / (l + 0.05)).toBeGreaterThan(3)
    expect(Math.max(...lums) - Math.min(...lums)).toBeLessThan(0.12)
  })

  it('is grey for someone with no name yet', () => {
    expect(personColor('  ')).toBe('#a8a29e')
  })
})
