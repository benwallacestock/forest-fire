import type { DashboardConfig } from '../dashboard/types'
import { normaliseToRanges } from '../date/ranges'
import type { Person } from '../people/types'

const KEY_DASHBOARDS = 'forestfire.dashboards.v1'
const KEY_PEOPLE = 'forestfire.people.v1'
const KEY_LINEAR = 'forestfire.linear.auth.v1'
/** Where a sign-in was kept in an older shape. Nothing reads it now, so it is cleared on sight. */
const KEY_OAUTH_LEGACY = 'forestfire.linear.oauth.v1'
const KEY_ISSUES_CACHE = 'forestfire.issues.v1'

/** Migrate older shapes on load:
 *   - peopleIds: string[] → peopleAssignments: PersonAssignment[]
 *   - drop teamHolidays (now per-person bulk-add)
 */
function migrateDashboard(d: DashboardConfig): DashboardConfig {
  const legacy = d as unknown as { peopleIds?: string[]; peopleAssignments?: unknown[]; teamHolidays?: unknown }
  const assignments = d.peopleAssignments ?? (legacy.peopleIds ? legacy.peopleIds.map((id) => ({ personId: id })) : [])
  const out = { ...d, peopleAssignments: assignments }
  // strip legacy teamHolidays so the type stays clean
  delete (out as { teamHolidays?: unknown }).teamHolidays
  void legacy
  return out
}
function migratePerson(p: Person): Person {
  return { ...p, holidays: normaliseToRanges(p.holidays as never) }
}

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function writeJSON(key: string, value: unknown): void {
  localStorage.setItem(key, JSON.stringify(value))
}

/** Fired on window whenever the stored dashboards or people change in this tab. */
export const DATA_CHANGED = 'forestfire:data-changed'
function announce(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(DATA_CHANGED))
}

// ---- dashboards ----

/**
 * A dashboard nobody filled in: no name, nothing chosen to track, no team, no
 * goals. The editor never saves one on purpose, so any in storage are leftovers
 * (a bug once saved one each time an edit page opened) and are dropped on load.
 */
function isBlankDashboard(d: DashboardConfig): boolean {
  const s = d.scope
  const nothingTracked =
    s.mode === 'milestone'
      ? !s.milestoneId && !s.projectId
      : s.mode === 'project'
        ? !s.projectId
        : s.mode === 'cycle'
          ? !s.cycleId
          : false
  return !d.name && nothingTracked && d.peopleAssignments.length === 0 && !d.scopeLines?.length && !d.estimateFromText
}

export function loadDashboards(): DashboardConfig[] {
  return readJSON<DashboardConfig[]>(KEY_DASHBOARDS, [])
    .map(migrateDashboard)
    .filter((d) => !isBlankDashboard(d))
}
export function saveDashboards(list: DashboardConfig[]): void {
  writeJSON(KEY_DASHBOARDS, list)
  announce()
}
export function upsertDashboard(cfg: DashboardConfig): DashboardConfig[] {
  const list = loadDashboards()
  const idx = list.findIndex((d) => d.id === cfg.id)
  if (idx >= 0) list[idx] = cfg
  else list.push(cfg)
  saveDashboards(list)
  return list
}
export function deleteDashboard(id: string): DashboardConfig[] {
  const list = loadDashboards().filter((d) => d.id !== id)
  saveDashboards(list)
  return list
}

// ---- people ----

export function loadPeople(): Person[] {
  return readJSON<Person[]>(KEY_PEOPLE, []).map(migratePerson)
}
export function savePeople(list: Person[]): void {
  writeJSON(KEY_PEOPLE, list)
  announce()
}
export function upsertPerson(p: Person): Person[] {
  const list = loadPeople()
  const idx = list.findIndex((x) => x.id === p.id)
  if (idx >= 0) list[idx] = p
  else list.push(p)
  savePeople(list)
  return list
}
export function deletePerson(id: string): Person[] {
  const list = loadPeople().filter((p) => p.id !== id)
  savePeople(list)
  return list
}

// ---- Linear issues cache (per dashboard scope) ----

export interface IssuesCacheEntry {
  /** When this snapshot was fetched. */
  fetchedAt: number
  /** Cached Linear issues. */
  issues: unknown[]
}

function cacheKeyForScope(scope: import('../dashboard/types').LinearScope): string {
  if (scope.mode === 'milestone') return `m:${scope.milestoneId}`
  if (scope.mode === 'project') return `p:${scope.projectId}`
  if (scope.mode === 'cycle') return `c:${scope.cycleId}`
  return `f:${JSON.stringify(scope.filter)}`
}

export function loadIssuesCache(scope: import('../dashboard/types').LinearScope): IssuesCacheEntry | null {
  const all = readJSON<Record<string, IssuesCacheEntry>>(KEY_ISSUES_CACHE, {})
  return all[cacheKeyForScope(scope)] ?? null
}

export function saveIssuesCache(scope: import('../dashboard/types').LinearScope, issues: unknown[]): void {
  const all = readJSON<Record<string, IssuesCacheEntry>>(KEY_ISSUES_CACHE, {})
  all[cacheKeyForScope(scope)] = { fetchedAt: Date.now(), issues }
  try {
    writeJSON(KEY_ISSUES_CACHE, all)
  } catch {
    // Storage is full. The cache is only a speed-up, so keep just this scope
    // rather than failing a fetch that otherwise worked.
    try {
      writeJSON(KEY_ISSUES_CACHE, { [cacheKeyForScope(scope)]: all[cacheKeyForScope(scope)] })
    } catch {
      /* still too big — go without a cache */
    }
  }
}

// ---- Linear connection ----

/** How this browser is connected to Linear: a personal API key, or an OAuth sign-in. */
export type LinearAuth =
  { kind: 'apiKey'; token: string } | { kind: 'oauth'; token: string; refreshToken?: string; expiresAt?: number }

/** The stored connection, or null when there is none. It never leaves this browser except to Linear. */
export function loadLinearAuth(): LinearAuth | null {
  try {
    localStorage.removeItem(KEY_OAUTH_LEGACY)
    const auth = readJSON<LinearAuth | null>(KEY_LINEAR, null)
    return auth?.token ? auth : null
  } catch {
    return null
  }
}
/** Fired on window whenever the stored Linear connection changes. */
export const AUTH_CHANGED = 'forestfire:auth-changed'
export function saveLinearAuth(auth: LinearAuth | null): void {
  if (!auth) localStorage.removeItem(KEY_LINEAR)
  else writeJSON(KEY_LINEAR, auth)
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(AUTH_CHANGED))
}
