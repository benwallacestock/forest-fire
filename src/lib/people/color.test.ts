import { describe, expect, it } from 'vitest'
import { personColors } from './color'

/** Relative luminance of a hex colour (WCAG). */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = Number.parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

const team = (names: string[]) => names.map((name, i) => ({ id: `p${i}`, name }))
const NAMES = ['Ben', 'Dan', 'Emma', 'Felix', 'Owen T', 'Matt', 'Nick', 'Raph']

describe('personColors', () => {
  it('gives everyone in the list a different colour', () => {
    const colors = Object.values(personColors(team(NAMES)))
    expect(colors).toHaveLength(NAMES.length)
    expect(new Set(colors).size).toBe(NAMES.length)
    for (const c of colors) expect(c).toMatch(/^#[0-9a-f]{6}$/)
  })

  it('does not depend on the order of the list', () => {
    const people = team(NAMES)
    expect(personColors([...people].reverse())).toEqual(personColors(people))
  })

  it('tells apart two people with the same name', () => {
    const colors = personColors(team(['Sam', 'Sam']))
    expect(colors.p0).not.toBe(colors.p1)
  })

  it('keeps every colour about as light as the rest, and dark enough for white text', () => {
    const lums = Object.values(personColors(team(Array.from({ length: 36 }, (_, i) => `person ${i}`)))).map(luminance)
    // White on the colour: contrast = 1.05 / (L + 0.05).
    for (const l of lums) expect(1.05 / (l + 0.05)).toBeGreaterThan(3)
    expect(Math.max(...lums) - Math.min(...lums)).toBeLessThan(0.12)
  })

  it('is empty for an empty list', () => {
    expect(personColors([])).toEqual({})
  })
})
