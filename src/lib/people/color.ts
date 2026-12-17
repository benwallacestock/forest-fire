// Everyone's colour has the same lightness and strength and differs only in hue (OKLCH), so white
// text reads equally well on all of them and no one person shouts on a chart.
const LIGHTNESS = 0.62
const CHROMA = 0.15
// Where on the wheel the first person sits.
const FIRST_HUE = 25

/** FNV-1a: a small, well-spread hash of a string. */
function hash(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/** An OKLCH colour as linear sRGB; a channel outside 0–1 means the screen can't show it. */
function oklchToLinear(l: number, c: number, hue: number): [number, number, number] {
  const a = c * Math.cos((hue * Math.PI) / 180)
  const b = c * Math.sin((hue * Math.PI) / 180)
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ]
}

function oklchToHex(l: number, c: number, hue: number): string {
  // Some hues can't be this strong at this lightness: ease the strength off until the screen can show it.
  let rgb = oklchToLinear(l, c, hue)
  for (let k = c; k > 0 && rgb.some((v) => v < -0.0005 || v > 1.0005); k -= 0.005) rgb = oklchToLinear(l, k, hue)
  return `#${rgb
    .map((v) => {
      const x = Math.min(1, Math.max(0, v))
      const srgb = x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055
      return Math.round(srgb * 255)
        .toString(16)
        .padStart(2, '0')
    })
    .join('')}`
}

/**
 * A colour for each person in a list, keyed by their id. People are put in order of their name's
 * hash and spread evenly round the colour wheel, so no two in the list are close, and the same
 * list gives the same colours on every device with nothing stored.
 */
export function personColors(people: { id: string; name: string }[]): Record<string, string> {
  const order = people
    .map((p) => ({ id: p.id, key: hash(p.name.trim().toLowerCase()) }))
    .sort((a, b) => a.key - b.key || a.id.localeCompare(b.id))
  const out: Record<string, string> = {}
  order.forEach((p, i) => {
    out[p.id] = oklchToHex(LIGHTNESS, CHROMA, (FIRST_HUE + (360 * i) / order.length) % 360)
  })
  return out
}
