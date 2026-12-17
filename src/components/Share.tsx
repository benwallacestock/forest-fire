import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import type { DashboardConfig } from '../lib/dashboard/types'
import type { Person } from '../lib/people/types'
import {
  applyImport,
  buildPayload,
  decodeShare,
  encodeShare,
  localMatch,
  type SharePayload,
  teamIds,
} from '../lib/share/share'
import { loadDashboards, loadPeople, saveDashboards, savePeople } from '../lib/storage/local-storage'
import { Banner, Button, Card, CardHead, Container, cx, EmptyState, Icon, Input, PageHead, Spinner } from './ui'

const scheduleSummary = (p: Person) =>
  `${p.weeklySchedule.length} ${p.weeklySchedule.length === 1 ? 'day' : 'days'} a week`
const teamSummary = (d: DashboardConfig) =>
  `${d.peopleAssignments.length} ${d.peopleAssignments.length === 1 ? 'person' : 'people'}`
const personName = (p: Person) => p.name.trim() || 'Unnamed person'
const dashboardName = (d: DashboardConfig) => d.name.trim() || 'Untitled dashboard'

/** One tickable line in a list of things to share or take. */
function PickRow({
  checked,
  locked,
  onChange,
  title,
  note,
  tag,
}: {
  checked: boolean
  /** Ticked and can't be unticked, with `note` saying why. */
  locked?: boolean
  onChange: (next: boolean) => void
  title: string
  note?: string
  /** A word on the right: "New", "Replaces yours". */
  tag?: { text: string; tone: 'new' | 'replace' }
}) {
  return (
    <label
      className={cx(
        'flex items-center gap-3 px-3 py-2.5 text-base',
        locked ? 'cursor-default' : 'cursor-pointer hover:bg-surface-2',
      )}
    >
      <input
        type="checkbox"
        className="size-4 shrink-0 accent-accent"
        checked={checked}
        disabled={locked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{title}</span>
        {note && <span className="block truncate text-xs text-muted">{note}</span>}
      </span>
      {tag && (
        <span
          className={cx(
            'shrink-0 rounded-full px-2 py-0.5 text-2xs font-semibold',
            tag.tone === 'new' ? 'bg-green-bg text-green' : 'bg-amber-bg text-amber',
          )}
        >
          {tag.text}
        </span>
      )}
    </label>
  )
}

/** A titled group of PickRows with "All" and "None" beside the title. */
function PickGroup({
  title,
  onAll,
  onNone,
  children,
}: {
  title: string
  onAll: () => void
  onNone: () => void
  children: React.ReactNode
}) {
  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-semibold">{title}</h3>
        <span className="flex gap-3 text-xs">
          <button type="button" className="link border-0 bg-transparent p-0" onClick={onAll}>
            All
          </button>
          <button type="button" className="link border-0 bg-transparent p-0" onClick={onNone}>
            None
          </button>
        </span>
      </div>
      <div className="divide-y divide-border overflow-hidden rounded-sm border border-border">{children}</div>
    </section>
  )
}

function toggled(set: Set<string>, id: string, on: boolean): Set<string> {
  const next = new Set(set)
  if (on) next.add(id)
  else next.delete(id)
  return next
}

/** Pulls the packed text out of a pasted share link (or takes the text as it is). */
function pastedData(text: string): string {
  const at = text.indexOf('#/import/')
  return (at >= 0 ? text.slice(at + '#/import/'.length) : text).trim()
}

/** The Share screen: pick dashboards and people and get a link that carries a copy of them, or open a link you were sent. */
export function SharePage() {
  const navigate = useNavigate()
  const [all] = useState(() => ({ dashboards: loadDashboards(), people: loadPeople() }))
  const [dashboardIds, setDashboardIds] = useState(() => new Set(all.dashboards.map((d) => d.id)))
  const [personIds, setPersonIds] = useState(() => new Set(all.people.map((p) => p.id)))
  const [link, setLink] = useState('')
  const [copied, setCopied] = useState(false)
  const [pasted, setPasted] = useState('')

  // People on a picked dashboard's team always go with it.
  const onTeams = useMemo(
    () => teamIds(all.dashboards.filter((d) => dashboardIds.has(d.id))),
    [all.dashboards, dashboardIds],
  )
  const payload = useMemo(() => buildPayload(dashboardIds, personIds, all), [dashboardIds, personIds, all])
  const count = payload.dashboards.length + payload.people.length
  const nothingHere = all.dashboards.length === 0 && all.people.length === 0

  useEffect(() => {
    let stale = false
    setCopied(false)
    encodeShare(payload).then((text) => {
      if (!stale) setLink(`${location.origin}${location.pathname}#/import/${text}`)
    })
    return () => {
      stale = true
    }
  }, [payload])

  async function copy() {
    await navigator.clipboard.writeText(link)
    setCopied(true)
  }

  return (
    <Container narrow>
      <PageHead
        title="Share"
        lede="Send someone a copy of your dashboards and people as a link. They choose what to take; nothing is kept in sync afterwards."
      />
      <div className="space-y-4">
        <Card>
          <CardHead title="Share your setup" sub="Tick what goes in the link." />
          {nothingHere ? (
            <EmptyState compact icon="users" title="Nothing to share yet">
              <div>Add a dashboard or some people first.</div>
            </EmptyState>
          ) : (
            <div className="flex flex-col gap-6">
              {all.dashboards.length > 0 && (
                <PickGroup
                  title="Dashboards"
                  onAll={() => setDashboardIds(new Set(all.dashboards.map((d) => d.id)))}
                  onNone={() => setDashboardIds(new Set())}
                >
                  {all.dashboards.map((d) => (
                    <PickRow
                      key={d.id}
                      checked={dashboardIds.has(d.id)}
                      onChange={(on) => setDashboardIds((s) => toggled(s, d.id, on))}
                      title={dashboardName(d)}
                      note={teamSummary(d)}
                    />
                  ))}
                </PickGroup>
              )}
              {all.people.length > 0 && (
                <PickGroup
                  title="People"
                  onAll={() => setPersonIds(new Set(all.people.map((p) => p.id)))}
                  onNone={() => setPersonIds(new Set())}
                >
                  {all.people.map((p) => {
                    const onTeam = onTeams.has(p.id)
                    return (
                      <PickRow
                        key={p.id}
                        checked={onTeam || personIds.has(p.id)}
                        locked={onTeam}
                        onChange={(on) => setPersonIds((s) => toggled(s, p.id, on))}
                        title={personName(p)}
                        note={onTeam ? 'On a dashboard you picked' : scheduleSummary(p)}
                      />
                    )
                  })}
                </PickGroup>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                <p className="max-w-[52ch] text-xs text-muted">
                  The link holds each person's name, working week and time off, and each dashboard's setup. It holds
                  nothing from Linear: no key and no tickets. Anyone with the link can read what's in it.
                </p>
                <span className="flex items-center gap-3">
                  {copied && (
                    <span className="inline-flex items-center gap-1.5 text-sm text-green" role="status">
                      <Icon name="check" size={14} /> Link copied
                    </span>
                  )}
                  <Button onClick={copy} disabled={count === 0 || !link}>
                    <Icon name="copy" /> Copy link to {count} {count === 1 ? 'item' : 'items'}
                  </Button>
                </span>
              </div>
            </div>
          )}
        </Card>
        <Card>
          <CardHead title="Open a link you were sent" sub="Opening the link in this browser does the same thing." />
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (pastedData(pasted)) navigate(`/import/${pastedData(pasted)}`)
            }}
          >
            <Input
              className="min-w-0 flex-[1_1_260px]"
              mono
              value={pasted}
              onChange={(e) => setPasted(e.target.value)}
              placeholder="Paste a share link"
              aria-label="Share link"
              spellCheck={false}
            />
            <Button type="submit" variant="secondary" disabled={!pastedData(pasted)}>
              Open
            </Button>
          </form>
        </Card>
      </div>
    </Container>
  )
}

/** Where a share link lands: what's in it, ticked by default, and a button to take the ticked ones. */
export function ImportPage() {
  const { data = '' } = useParams()
  const navigate = useNavigate()
  const [payload, setPayload] = useState<SharePayload | null>(null)
  const [error, setError] = useState('')
  const [local] = useState(() => ({ dashboards: loadDashboards(), people: loadPeople() }))
  const [dashboardIds, setDashboardIds] = useState(new Set<string>())
  const [personIds, setPersonIds] = useState(new Set<string>())

  useEffect(() => {
    let stale = false
    decodeShare(data).then(
      (p) => {
        if (stale) return
        setPayload(p)
        setDashboardIds(new Set(p.dashboards.map((d) => d.id)))
        setPersonIds(new Set(p.people.map((x) => x.id)))
      },
      (e: Error) => !stale && setError(e.message),
    )
    return () => {
      stale = true
    }
  }, [data])

  if (error) {
    return (
      <Container narrow>
        <EmptyState icon="alert" title="This link can't be opened">
          <div>{error}</div>
          <Button className="mt-3" variant="secondary" onClick={() => navigate('/')}>
            Go to Forest Fire
          </Button>
        </EmptyState>
      </Container>
    )
  }
  if (!payload) {
    return (
      <Container narrow>
        <div className="flex items-center justify-center gap-2 py-12 text-muted">
          <Spinner /> Reading the link…
        </div>
      </Container>
    )
  }

  const count = dashboardIds.size + personIds.size
  // A ticked dashboard's team member who is unticked and isn't here already would be left off its team.
  const leftOff = payload.dashboards
    .filter((d) => dashboardIds.has(d.id))
    .flatMap((d) => d.peopleAssignments.map((a) => payload.people.find((p) => p.id === a.personId)))
    .filter((p): p is Person => !!p && !personIds.has(p.id) && !localMatch(p, local.people))
  const leftOffNames = [...new Set(leftOff.map(personName))]

  function take() {
    if (!payload) return
    const next = applyImport(payload, { dashboardIds, personIds }, local)
    savePeople(next.people)
    saveDashboards(next.dashboards)
    const only = dashboardIds.size === 1 ? [...dashboardIds][0] : null
    navigate(only ? `/dashboards/${only}` : dashboardIds.size > 0 ? '/' : '/people')
  }

  return (
    <Container narrow>
      <PageHead
        title="Someone shared a setup with you"
        lede="Tick what you want. It's copied into this browser; later changes on their side won't follow unless they share again."
      />
      <Card className="flex flex-col gap-6">
        {payload.dashboards.length > 0 && (
          <PickGroup
            title="Dashboards"
            onAll={() => setDashboardIds(new Set(payload.dashboards.map((d) => d.id)))}
            onNone={() => setDashboardIds(new Set())}
          >
            {payload.dashboards.map((d) => {
              const mine = local.dashboards.some((x) => x.id === d.id)
              return (
                <PickRow
                  key={d.id}
                  checked={dashboardIds.has(d.id)}
                  onChange={(on) => setDashboardIds((s) => toggled(s, d.id, on))}
                  title={dashboardName(d)}
                  note={teamSummary(d)}
                  tag={mine ? { text: 'Replaces yours', tone: 'replace' } : { text: 'New', tone: 'new' }}
                />
              )
            })}
          </PickGroup>
        )}
        {payload.people.length > 0 && (
          <PickGroup
            title="People"
            onAll={() => setPersonIds(new Set(payload.people.map((p) => p.id)))}
            onNone={() => setPersonIds(new Set())}
          >
            {payload.people.map((p) => {
              const mine = localMatch(p, local.people)
              return (
                <PickRow
                  key={p.id}
                  checked={personIds.has(p.id)}
                  onChange={(on) => setPersonIds((s) => toggled(s, p.id, on))}
                  title={personName(p)}
                  note={`${scheduleSummary(p)} · ${p.holidays.length} time off ${p.holidays.length === 1 ? 'entry' : 'entries'}`}
                  tag={
                    mine ? { text: `Replaces your ${personName(mine)}`, tone: 'replace' } : { text: 'New', tone: 'new' }
                  }
                />
              )
            })}
          </PickGroup>
        )}
        {payload.dashboards.length === 0 && payload.people.length === 0 && (
          <p className="text-muted">There's nothing in this link.</p>
        )}
        {leftOffNames.length > 0 && (
          <Banner tone="warn" icon="alert">
            {leftOffNames.join(', ')} {leftOffNames.length === 1 ? "isn't" : "aren't"} ticked, so{' '}
            {leftOffNames.length === 1 ? "they'll" : "they'll each"} be left off the team of the dashboards you take.
          </Banner>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-muted">
            Someone who's already here under the same name is updated, not added twice.
          </span>
          <span className="flex gap-2">
            <Button variant="secondary" onClick={() => navigate('/')}>
              Cancel
            </Button>
            <Button onClick={take} disabled={count === 0}>
              Add {count} {count === 1 ? 'item' : 'items'}
            </Button>
          </span>
        </div>
      </Card>
    </Container>
  )
}
