import type { DashboardConfig } from '../dashboard/types'
import type { Person } from '../people/types'

/* Sharing without a server: the dashboards and people someone picks are packed
   into a link. Whoever opens it chooses what to take, and gets a copy in their
   own browser. Nothing about Linear travels with it: no key, no tickets. */

export interface SharePayload {
  v: 1
  dashboards: DashboardConfig[]
  people: Person[]
}

/** What to put in a link: the picked dashboards, the picked people, and everyone on a picked dashboard's team. */
export function buildPayload(
  dashboardIds: Iterable<string>,
  personIds: Iterable<string>,
  all: { dashboards: DashboardConfig[]; people: Person[] },
): SharePayload {
  const wantDash = new Set(dashboardIds)
  const dashboards = all.dashboards.filter((d) => wantDash.has(d.id))
  const wantPeople = new Set([...personIds, ...teamIds(dashboards)])
  return { v: 1, dashboards, people: all.people.filter((p) => wantPeople.has(p.id)) }
}

/** The ids of everyone on these dashboards' teams. */
export function teamIds(dashboards: DashboardConfig[]): Set<string> {
  return new Set(dashboards.flatMap((d) => d.peopleAssignments.map((a) => a.personId)))
}

async function pipe(bytes: Uint8Array, through: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const writer = through.writable.getWriter()
  // Not awaited: the write only settles once the other end is read, below. A failure shows up there too.
  writer.write(bytes as BufferSource).catch(() => {})
  writer.close().catch(() => {})
  const chunks: Uint8Array[] = []
  const reader = through.readable.getReader()
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
  }
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0))
  let at = 0
  for (const c of chunks) {
    out.set(c, at)
    at += c.length
  }
  return out
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(text: string): Uint8Array {
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(binary, (c) => c.charCodeAt(0))
}

/** The payload as the text that goes in a link: JSON, compressed, in URL-safe base64. */
export async function encodeShare(payload: SharePayload): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(payload))
  return toBase64Url(await pipe(json, new CompressionStream('deflate-raw')))
}

/** Reads a link's text back. Throws if it is cut short, mangled, or not one of ours. */
export async function decodeShare(text: string): Promise<SharePayload> {
  let parsed: unknown
  try {
    const json = await pipe(fromBase64Url(text.trim()), new DecompressionStream('deflate-raw'))
    parsed = JSON.parse(new TextDecoder().decode(json))
  } catch {
    throw new Error("This link can't be read. It may have been cut short when it was copied.")
  }
  const p = parsed as Partial<SharePayload> | null
  if (!p || p.v !== 1 || !Array.isArray(p.dashboards) || !Array.isArray(p.people)) {
    throw new Error("This link isn't a Forest Fire share link, or it was made by a newer version.")
  }
  const dashboards = p.dashboards.filter(
    (d) => d && typeof d.id === 'string' && d.scope && Array.isArray(d.peopleAssignments),
  )
  const people = p.people.filter(
    (x) => x && typeof x.id === 'string' && Array.isArray(x.weeklySchedule) && Array.isArray(x.holidays),
  )
  return { v: 1, dashboards, people }
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/** The person already here that a shared one stands for: the same id (shared before), else the same name. */
export function localMatch(shared: Person, local: Person[]): Person | undefined {
  return (
    local.find((p) => p.id === shared.id) ??
    (shared.name.trim() ? local.find((p) => sameName(p.name, shared.name)) : undefined)
  )
}

/**
 * Takes the picked dashboards and people from a link into what is already here.
 *  - A person who matches one here (see `localMatch`) replaces them, keeping the id used here, so
 *    dashboards that already count them still do. Anyone else is added.
 *  - A dashboard with the same id as one here replaces it. Any other is added.
 *  - A dashboard's team member who was neither picked nor is here already is left off its team.
 */
export function applyImport(
  payload: SharePayload,
  picked: { dashboardIds: Iterable<string>; personIds: Iterable<string> },
  local: { dashboards: DashboardConfig[]; people: Person[] },
): { dashboards: DashboardConfig[]; people: Person[] } {
  const pickedPeople = new Set(picked.personIds)
  const pickedDashboards = new Set(picked.dashboardIds)

  const people = [...local.people]
  // Shared id → the id that person has here.
  const idHere = new Map<string, string>()
  for (const shared of payload.people) {
    const match = localMatch(shared, local.people)
    if (!pickedPeople.has(shared.id)) {
      if (match) idHere.set(shared.id, match.id)
      continue
    }
    if (match) {
      people[people.findIndex((p) => p.id === match.id)] = { ...shared, id: match.id }
      idHere.set(shared.id, match.id)
    } else {
      people.push(shared)
      idHere.set(shared.id, shared.id)
    }
  }

  const dashboards = [...local.dashboards]
  for (const shared of payload.dashboards) {
    if (!pickedDashboards.has(shared.id)) continue
    const incoming: DashboardConfig = {
      ...shared,
      peopleAssignments: shared.peopleAssignments.flatMap((a) => {
        const id = idHere.get(a.personId) ?? (local.people.some((p) => p.id === a.personId) ? a.personId : null)
        return id ? [{ ...a, personId: id }] : []
      }),
    }
    const at = dashboards.findIndex((d) => d.id === shared.id)
    if (at >= 0) dashboards[at] = incoming
    else dashboards.push(incoming)
  }
  return { dashboards, people }
}
