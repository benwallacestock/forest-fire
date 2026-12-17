import type { LinearIssue } from '../linear/types'
import type { EstimateFromText } from './types'

export type CompiledPattern = { ok: true; re: RegExp } | { ok: false; error: string }

/** Compile a user-typed pattern. Case-insensitive, and ^/$ match per line. */
export function compileEstimatePattern(pattern: string): CompiledPattern {
  if (!pattern.trim()) return { ok: false, error: 'Enter a pattern.' }
  try {
    return { ok: true, re: new RegExp(pattern, 'im') }
  } catch (e) {
    return { ok: false, error: (e as Error).message }
  }
}

/**
 * The number `re` finds in an issue's title or description, or null. The first
 * capture group is the number; a pattern without one uses the whole match.
 */
export function extractEstimate(issue: LinearIssue, re: RegExp): number | null {
  const text = `${issue.title}\n${issue.description ?? ''}`
  const m = re.exec(text)
  if (!m) return null
  const raw = (m[1] ?? m[0]).trim().replace(',', '.')
  if (raw === '') return null
  const n = Number(raw)
  return Number.isFinite(n) && n >= 0 ? n : null
}

export interface EstimateMatch {
  value: number
  /** The line the match sits on, stripped of markdown, so a person can see which estimate it is. */
  line: string
}

/**
 * Every place `re` matches in an issue, in reading order. extractEstimate uses
 * the first; the rest show when a ticket carries more than one estimate.
 */
export function allEstimateMatches(issue: LinearIssue, re: RegExp): EstimateMatch[] {
  const text = `${issue.title}\n${issue.description ?? ''}`
  const all = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`)
  const out: EstimateMatch[] = []
  for (const m of text.matchAll(all)) {
    if (m[0] === '') continue
    const raw = (m[1] ?? m[0]).trim().replace(',', '.')
    const n = Number(raw)
    if (raw === '' || !Number.isFinite(n) || n < 0) continue
    const start = text.lastIndexOf('\n', m.index) + 1
    const end = text.indexOf('\n', m.index + m[0].length)
    // Keep the label before the number, drop whatever follows the match on that line.
    const line = text.slice(start, Math.min(end === -1 ? text.length : end, m.index + m[0].length + 8))
    out.push({
      value: n,
      line: line
        .replace(/[*_`#>]/g, '')
        .trim()
        .slice(-48),
    })
  }
  return out
}

export interface EstimateSourceResult {
  /** Issues with `estimate` replaced — new objects; the input is never mutated. */
  issues: LinearIssue[]
  /** True when a valid pattern was applied. */
  active: boolean
  /** Tickets the pattern found a number in. */
  matched: number
  /** The tickets it found nothing in (as passed in, with Linear's estimate). */
  unmatched: LinearIssue[]
  total: number
  /** Set when the pattern doesn't compile; estimates are then left as Linear's. */
  error?: string
  /** Some issues have no description loaded at all (cached before it was fetched) — refresh to fix. */
  missingText: boolean
}

/**
 * Swap each issue's estimate for the one written in its text. Everything
 * downstream (snapshot, chart, velocity) keeps reading `issue.estimate`.
 */
export function applyEstimateSource(issues: LinearIssue[], source: EstimateFromText | undefined): EstimateSourceResult {
  const untouched = {
    issues,
    active: false,
    matched: 0,
    unmatched: [] as LinearIssue[],
    total: issues.length,
    missingText: false,
  }
  if (!source) return untouched
  const compiled = compileEstimatePattern(source.pattern)
  if (!compiled.ok) return { ...untouched, error: compiled.error }

  const unmatched: LinearIssue[] = []
  const out = issues.map((iss) => {
    const found = extractEstimate(iss, compiled.re)
    if (found === null) unmatched.push(iss)
    return { ...iss, estimate: found ?? (source.fallbackToLinear ? iss.estimate : null) }
  })
  return {
    issues: out,
    active: true,
    matched: issues.length - unmatched.length,
    unmatched,
    total: issues.length,
    missingText: issues.some((i) => i.description === undefined),
  }
}
