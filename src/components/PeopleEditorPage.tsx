import { useEffect, useRef, useState } from 'react'
import type { DateRange } from '../lib/date/ranges'
import { halvesOff, setDayOff } from '../lib/date/ranges'
import { toISO } from '../lib/date/working-days'
import { workingDaysOff } from '../lib/people/capacity'
import type { Person } from '../lib/people/types'
import { deletePerson, loadPeople, upsertPerson } from '../lib/storage/local-storage'
import { TeamTimeline } from './TeamTimeline'
import {
  Avatar,
  Button,
  ConfirmButton,
  Container,
  cx,
  Disclosure,
  EmptyState,
  Field,
  fmtNum,
  Helper,
  Icon,
  IconButton,
  Input,
  PageHead,
  personColor,
  SaveState,
  WeekDots,
  WeekdayPicker,
} from './ui'

function newPerson(): Person {
  return {
    id: crypto.randomUUID(),
    name: '',
    weeklySchedule: [1, 2, 3, 4, 5],
    holidays: [],
  }
}

function sortHolidays(rs: DateRange[]): DateRange[] {
  return [...rs].sort((a, b) => a.start.localeCompare(b.start))
}

function fmtDayCount(n: number) {
  return `${fmtNum(n)} day${n === 1 ? '' : 's'}`
}

const WEEKDAY_INITIALS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const WEEKDAY_NAMES = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']

const KEY_ITEM = 'inline-flex items-center gap-1.5'
const SWATCH =
  'inline-flex h-3.5 w-[22px] overflow-hidden rounded-xs shadow-[inset_0_0_0_1px_var(--color-border-strong)]'

// One half of a day in the calendar: the morning on the left, the afternoon on the right.
const HALF =
  'absolute inset-y-0.5 grid place-items-center text-[9.5px] font-bold tracking-[0.04em] not-italic transition-colors duration-80'
// Taken off: filled. Pointing at the day shows its name.
const HALF_ON = 'w-1/2 bg-accent group-hover:text-white hover:bg-accent-hover'
// Still worked: pointing at the day names both halves, with the one under the pointer picked out.
const HALF_FREE =
  'w-[calc(50%-3px)] group-hover:bg-sunken group-hover:text-muted group-hover:hover:bg-accent-border group-hover:hover:text-accent-hover'

/** Every date from one day to another, either way round, inclusive. */
function daysBetween(a: string, b: string): string[] {
  const [from, to] = a <= b ? [a, b] : [b, a]
  const out: string[] = []
  const d = new Date(`${from}T00:00:00`)
  while (toISO(d) <= to) {
    out.push(toISO(d))
    d.setDate(d.getDate() + 1)
  }
  return out
}

/**
 * Time off as a calendar. Each day is two halves: click the left half for the
 * morning, the right half for the afternoon. Drag to book everything from the
 * half the press began on to the half it is over now (or, starting on a half
 * that's already off, to give those back).
 */
function TimeOffCalendar({ person, onChange }: { person: Person; onChange: (holidays: DateRange[]) => void }) {
  // The first of the two months shown, as [year, month].
  const [first, setFirst] = useState(() => {
    const d = new Date()
    return [d.getFullYear(), d.getMonth()] as const
  })
  const today = toISO(new Date())
  const step = (by: number) =>
    setFirst(([y, m]) => {
      const d = new Date(y, m + by, 1)
      return [d.getFullYear(), d.getMonth()] as const
    })
  const worksOn = (iso: string) => person.weeklySchedule.includes(new Date(`${iso}T00:00:00`).getDay())

  // A press in progress: the half it began on, the time off as it was then, whether it is giving time back,
  // the half it was last over, and whether it has left the half it began on.
  const press = useRef<{
    iso: string
    half: 'am' | 'pm'
    base: DateRange[]
    clear: boolean
    over: string
    dragged: boolean
  } | null>(null)
  const latest = useRef({ onChange })
  latest.current = { onChange }
  useEffect(() => {
    const up = () => {
      const p = press.current
      press.current = null
      if (!p || p.dragged) return
      // A plain click: flip the half that was clicked.
      const off = halvesOff(p.base, p.iso)
      latest.current.onChange(setDayOff(p.base, p.iso, { ...off, [p.half]: !off[p.half] }))
    }
    window.addEventListener('mouseup', up)
    return () => window.removeEventListener('mouseup', up)
  }, [])
  function dragTo(iso: string, half: 'am' | 'pm') {
    const p = press.current
    if (!p || p.over === iso + half) return
    p.over = iso + half
    p.dragged = true
    // The stretch runs from the earlier of the two halves to the later, whichever way the drag went.
    const [from, to] = p.iso + p.half <= iso + half ? [p, { iso, half }] : [{ iso, half }, p]
    let next = p.base
    for (const d of daysBetween(from.iso, to.iso)) {
      if (!worksOn(d)) continue
      const was = halvesOff(p.base, d)
      const am = d !== from.iso || from.half === 'am'
      const pm = d !== to.iso || to.half === 'pm'
      next = setDayOff(next, d, { am: am ? !p.clear : was.am, pm: pm ? !p.clear : was.pm })
    }
    onChange(next)
  }

  const month = (offset: number) => {
    const start = new Date(first[0], first[1] + offset, 1)
    const days = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate()
    // Weeks start on Monday.
    const lead = (start.getDay() + 6) % 7
    return (
      <div key={offset}>
        {/* The month's name, with the arrow that moves the pair of months at the outer end of each. */}
        <div className="mb-2 grid grid-cols-[32px_1fr_32px] items-center">
          {offset === 0 ? (
            <IconButton onClick={() => step(-1)} aria-label="Earlier months" title="Earlier">
              <Icon name="chevronLeft" />
            </IconButton>
          ) : (
            <span />
          )}
          <span className="text-center text-base font-semibold">
            {start.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}
          </span>
          {offset === 1 && (
            <IconButton onClick={() => step(1)} aria-label="Later months" title="Later">
              <Icon name="chevronRight" />
            </IconButton>
          )}
        </div>
        {/* No gap between days, so time off that runs on reads as one bar. */}
        <div className="grid grid-cols-[repeat(7,44px)] gap-x-0 gap-y-1 select-none">
          {WEEKDAY_INITIALS.map((w, i) => (
            <span key={WEEKDAY_NAMES[i]} className="grid h-[22px] place-items-center text-2xs font-semibold text-faint">
              {w}
            </span>
          ))}
          {Array.from({ length: lead }, (_, i) => (
            <span key={`lead-${WEEKDAY_NAMES[i]}`} />
          ))}
          {Array.from({ length: days }, (_, i) => {
            const date = new Date(start.getFullYear(), start.getMonth(), i + 1)
            const iso = toISO(date)
            const works = person.weeklySchedule.includes(date.getDay())
            const off = halvesOff(person.holidays, iso)
            const whole = works && off.am && off.pm
            const half = works && off.am !== off.pm
            const isToday = iso === today
            const label = date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
            // Time off that runs on from the day before, or into the day after, on the same row joins into one bar.
            const beside = (by: number, half: 'am' | 'pm') => {
              const d = new Date(start.getFullYear(), start.getMonth(), i + 1 + by)
              return (
                d.getMonth() === start.getMonth() &&
                person.weeklySchedule.includes(d.getDay()) &&
                halvesOff(person.holidays, toISO(d))[half]
              )
            }
            const joinsLeft = date.getDay() !== 1 && beside(-1, 'pm')
            const joinsRight = date.getDay() !== 0 && beside(1, 'am')
            return (
              <button
                key={iso}
                type="button"
                className={cx(
                  'group relative h-[34px] border-0 bg-transparent p-0 text-sm tabular-nums',
                  'focus-visible:rounded-sm focus-visible:-outline-offset-2',
                  works ? 'text-text' : 'text-faint opacity-55',
                )}
                disabled={!works}
                aria-pressed={works ? off.am || off.pm : undefined}
                aria-label={`${label}${!works ? ', not a working day' : off.am && off.pm ? ', off' : off.am ? ', morning off' : off.pm ? ', afternoon off' : ''}`}
                title={!works ? 'Not a working day' : undefined}
                onMouseDown={(e) => {
                  if (e.button !== 0) return
                  const box = e.currentTarget.getBoundingClientRect()
                  const half = e.clientX < box.left + box.width / 2 ? 'am' : 'pm'
                  press.current = {
                    iso,
                    half,
                    base: person.holidays,
                    clear: off[half],
                    over: iso + half,
                    dragged: false,
                  }
                }}
                onMouseMove={(e) => {
                  if (!press.current) return
                  const box = e.currentTarget.getBoundingClientRect()
                  dragTo(iso, e.clientX < box.left + box.width / 2 ? 'am' : 'pm')
                }}
                // From the keyboard there are no halves to aim at: flip the whole day.
                onClick={(e) => {
                  if (e.detail === 0)
                    onChange(setDayOff(person.holidays, iso, off.am || off.pm ? null : { am: true, pm: true }))
                }}
              >
                {works && (
                  <i
                    className={cx(
                      HALF,
                      'left-0',
                      off.am
                        ? cx(HALF_ON, !joinsLeft && 'rounded-l-sm', !off.pm && 'rounded-r-sm')
                        : cx(HALF_FREE, 'ml-0.5 rounded-l-sm'),
                      // A half day keeps its half named.
                      off.am && half ? 'text-white' : 'text-transparent',
                    )}
                    title="Morning"
                    aria-hidden="true"
                  >
                    AM
                  </i>
                )}
                {works && (
                  <i
                    className={cx(
                      HALF,
                      'right-0',
                      off.pm
                        ? cx(HALF_ON, !off.am && 'rounded-l-sm', !joinsRight && 'rounded-r-sm')
                        : cx(HALF_FREE, 'mr-0.5 rounded-r-sm'),
                      off.pm && half ? 'text-white' : 'text-transparent',
                    )}
                    title="Afternoon"
                    aria-hidden="true"
                  >
                    PM
                  </i>
                )}
                {/* The number sits over both halves and lets clicks through to them. On a half day it moves into
                    the half that's still worked, so it never straddles the fill. */}
                <span
                  className={cx(
                    'pointer-events-none relative block',
                    works && 'group-hover:opacity-0',
                    whole && 'font-semibold text-white',
                    half && 'text-xs font-semibold',
                    half && (off.am ? 'pl-[50%]' : 'pr-[50%]'),
                    isToday && !whole && 'text-accent',
                    isToday && !whole && !half && 'font-extrabold',
                  )}
                >
                  {i + 1}
                </span>
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  return (
    <div className="rounded-md border border-border bg-surface-2 p-5 max-sm:p-3">
      <div className="flex flex-wrap items-start justify-center gap-x-8 gap-y-6">
        {month(0)}
        {month(1)}
      </div>
      {/* The key: the left half of a day is its morning, the right half its afternoon. */}
      <ul
        className="mt-5 flex flex-wrap justify-center gap-x-5 gap-y-2 border-t border-border pt-4 text-xs text-muted"
        aria-label="How time off is shown"
      >
        <li className={KEY_ITEM}>
          <span className={SWATCH}>
            <i className="flex-1 bg-accent" />
            <i className="flex-1" />
          </span>{' '}
          Morning off
        </li>
        <li className={KEY_ITEM}>
          <span className={SWATCH}>
            <i className="flex-1" />
            <i className="flex-1 bg-accent" />
          </span>{' '}
          Afternoon off
        </li>
        <li className={KEY_ITEM}>
          <span className={SWATCH}>
            <i className="flex-1 bg-accent" />
            <i className="flex-1 bg-accent" />
          </span>{' '}
          Whole day off
        </li>
      </ul>
    </div>
  )
}

function PersonCard({
  person,
  color,
  expanded,
  onToggle,
  onChange,
  onRemove,
}: {
  person: Person
  color: string
  expanded: boolean
  onToggle: () => void
  onChange: (p: Person) => void
  onRemove: () => void
}) {
  const sorted = sortHolidays(person.holidays)
  const totalHolidayDays = sorted.reduce((sum, r) => sum + workingDaysOff(person, r), 0)

  return (
    <Disclosure
      open={expanded}
      onOpenChange={onToggle}
      lead={<Avatar name={person.name} color={color} size="lg" />}
      title={person.name || <span className="text-faint">New person</span>}
      sub={
        <>
          <WeekDots value={person.weeklySchedule} />
          {person.weeklySchedule.length} days a week
          {totalHolidayDays > 0 && <span>· {fmtDayCount(totalHolidayDays)} off booked</span>}
        </>
      }
    >
      <div className="space-y-8">
        <Field label="Name">
          <Input
            className="max-w-[360px]"
            value={person.name}
            onChange={(e) => onChange({ ...person, name: e.target.value })}
            placeholder="e.g. Ben W-S"
            autoFocus={!person.name}
          />
        </Field>
        <Field as="div" label="Usual working week">
          <WeekdayPicker
            value={person.weeklySchedule}
            onChange={(next) => onChange({ ...person, weeklySchedule: next })}
          />
        </Field>
        <Field
          as="div"
          label={
            <>
              Time off
              {sorted.length > 0 && (
                <span className="ml-auto font-medium text-muted">{fmtDayCount(totalHolidayDays)} booked</span>
              )}
            </>
          }
        >
          <TimeOffCalendar person={person} onChange={(holidays) => onChange({ ...person, holidays })} />
          <Helper>
            Point at a day and click <b>AM</b> or <b>PM</b> to take that half off; click it again to give it back. Drag
            to take everything from one half to another.
          </Helper>
        </Field>
        <div className="flex justify-end border-t border-border pt-4">
          <ConfirmButton size="sm" confirmLabel="Click again to remove" onConfirm={onRemove}>
            <Icon name="trash" /> Remove person
          </ConfirmButton>
        </div>
      </div>
    </Disclosure>
  )
}

export function PeopleEditorPage() {
  const [people, setPeople] = useState<Person[]>([])
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [savedFlash, setSavedFlash] = useState(false)

  useEffect(() => {
    const list = loadPeople()
    setPeople(list)
    if (list.length === 1) setExpandedId(list[0].id)
  }, [])

  function flashSaved() {
    setSavedFlash(true)
    window.setTimeout(() => setSavedFlash(false), 1200)
  }
  function update(p: Person) {
    const next = { ...p, holidays: sortHolidays(p.holidays) }
    setPeople((prev) => prev.map((x) => (x.id === p.id ? next : x)))
    upsertPerson(next)
    flashSaved()
  }
  function add() {
    const p = newPerson()
    setPeople((prev) => [...prev, p])
    setExpandedId(p.id)
    upsertPerson(p)
    flashSaved()
  }
  function remove(id: string) {
    setPeople((prev) => prev.filter((p) => p.id !== id))
    deletePerson(id)
    flashSaved()
  }

  return (
    <Container narrow>
      <PageHead
        title="People"
        lede="Each person's working week and time off. Dashboards use these to work out how much capacity the team really has."
      >
        <Button onClick={add}>
          <Icon name="plus" /> Add person
        </Button>
      </PageHead>

      {people.length === 0 ? (
        <EmptyState icon="users" title="No people yet">
          <div>Add your team so dashboards can measure progress against real capacity.</div>
          <Button className="mt-3" onClick={add}>
            <Icon name="plus" /> Add your first person
          </Button>
        </EmptyState>
      ) : (
        <>
          {people.length > 1 && (
            <TeamTimeline
              people={people}
              colorOf={personColor}
              onOpen={(id) => {
                setExpandedId(id)
                // Once it has opened, bring it into view.
                window.setTimeout(
                  () => document.getElementById(`person-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
                  50,
                )
              }}
            />
          )}
          <div className="space-y-2">
            {people.map((p, i) => (
              // Somewhere for the timeline to scroll to, clear of the top bar.
              <div key={p.id} id={`person-${p.id}`} className="scroll-mt-20">
                <PersonCard
                  person={p}
                  color={personColor(i)}
                  expanded={expandedId === p.id}
                  onToggle={() => setExpandedId(expandedId === p.id ? null : p.id)}
                  onChange={update}
                  onRemove={() => remove(p.id)}
                />
              </div>
            ))}
          </div>
          <div className="mt-4">
            <SaveState flash={savedFlash} />
          </div>
        </>
      )}
    </Container>
  )
}
