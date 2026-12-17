import { useEffect, useRef, useState } from 'react'
import type { DateRange } from '../lib/date/ranges'
import { formatRange, halvesOff, setDayOff } from '../lib/date/ranges'
import { toISO } from '../lib/date/working-days'
import { workingDaysOff } from '../lib/people/capacity'
import type { Person } from '../lib/people/types'
import { deletePerson, loadPeople, upsertPerson } from '../lib/storage/local-storage'
import {
  Avatar,
  ConfirmButton,
  DateRangeInput,
  fmtNum,
  Icon,
  personColor,
  SaveState,
  Segmented,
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

function todayISO() {
  return new Date().toISOString().slice(0, 10)
}

function sortHolidays(rs: DateRange[]): DateRange[] {
  return [...rs].sort((a, b) => a.start.localeCompare(b.start))
}

/** Drop half-day flags that are unset or can't both apply (a single day can't start PM and end AM). */
function tidyRange(r: DateRange): DateRange {
  const out: DateRange = { start: r.start, end: r.end }
  const contradictory = r.start === r.end && r.startPart === 'pm' && r.endPart === 'am'
  if (r.startPart === 'pm' && !contradictory) out.startPart = 'pm'
  if (r.endPart === 'am' && !contradictory) out.endPart = 'am'
  return out
}

function fmtDayCount(n: number) {
  return `${fmtNum(n)} day${n === 1 ? '' : 's'}`
}

const PART_OPTIONS = {
  start: [
    { value: 'am' as const, label: 'AM', title: 'Off from the morning' },
    { value: 'pm' as const, label: 'PM', title: 'Off from midday' },
  ],
  end: [
    { value: 'am' as const, label: 'AM', title: 'Back at midday' },
    { value: 'pm' as const, label: 'PM', title: 'Off until the end of the day' },
  ],
}

/**
 * From <date> AM/PM → to <date> AM/PM, as one control. AM→PM on one day is the
 * whole day, AM→AM the morning, PM→PM the afternoon.
 */
function TimeOffFields({
  range,
  onChange,
  size,
}: {
  range: DateRange
  onChange: (next: DateRange) => void
  size?: 'sm'
}) {
  const single = range.start === range.end
  const set = (patch: Partial<DateRange>) => onChange(tidyRange({ ...range, ...patch }))
  return (
    <DateRangeInput
      size={size}
      start={range.start}
      end={range.end}
      startLabel="First day off"
      endLabel="Last day off"
      onChange={set}
      startExtra={
        <Segmented
          size="mini"
          label="First day: from morning or from midday"
          value={range.startPart === 'pm' ? 'pm' : 'am'}
          options={PART_OPTIONS.start}
          // On a single day, starting at midday can only mean the afternoon.
          onChange={(v) =>
            set(v === 'pm' ? { startPart: 'pm', ...(single ? { endPart: undefined } : {}) } : { startPart: undefined })
          }
        />
      }
      endExtra={
        <Segmented
          size="mini"
          label="Last day: until midday or until end of day"
          value={range.endPart === 'am' ? 'am' : 'pm'}
          options={PART_OPTIONS.end}
          onChange={(v) =>
            set(v === 'am' ? { endPart: 'am', ...(single ? { startPart: undefined } : {}) } : { endPart: undefined })
          }
        />
      }
    />
  )
}

const WEEKDAY_INITIALS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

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
 * morning, the right half for the afternoon. Drag across days to book them
 * whole (or, starting on a day that's already off, to give them back).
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

  // A press in progress: where it began, the time off as it was then, and whether it has left its first day.
  const press = useRef<{ iso: string; half: 'am' | 'pm'; base: DateRange[]; clear: boolean; dragged: boolean } | null>(
    null,
  )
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
  function dragTo(iso: string) {
    const p = press.current
    if (!p || (!p.dragged && iso === p.iso)) return
    p.dragged = true
    let next = p.base
    for (const d of daysBetween(p.iso, iso)) {
      if (worksOn(d)) next = setDayOff(next, d, p.clear ? null : { am: true, pm: true })
    }
    onChange(next)
  }

  const month = (offset: number) => {
    const start = new Date(first[0], first[1] + offset, 1)
    const days = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate()
    // Weeks start on Monday.
    const lead = (start.getDay() + 6) % 7
    return (
      <div className="cal-month" key={offset}>
        <div className="cal-title">{start.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</div>
        <div className="cal-grid">
          {WEEKDAY_INITIALS.map((w, i) => (
            <span key={`w${i}`} className="cal-dow">
              {w}
            </span>
          ))}
          {Array.from({ length: lead }, (_, i) => (
            <span key={`l${i}`} />
          ))}
          {Array.from({ length: days }, (_, i) => {
            const date = new Date(start.getFullYear(), start.getMonth(), i + 1)
            const iso = toISO(date)
            const works = person.weeklySchedule.includes(date.getDay())
            const off = halvesOff(person.holidays, iso)
            const state = !works ? 'rest' : off.am && off.pm ? 'off' : off.am ? 'half am' : off.pm ? 'half pm' : ''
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
                className={`cal-day ${state} ${iso === today ? 'today' : ''}`}
                disabled={!works}
                aria-pressed={works ? off.am || off.pm : undefined}
                aria-label={`${label}${!works ? ', not a working day' : off.am && off.pm ? ', off' : off.am ? ', morning off' : off.pm ? ', afternoon off' : ''}`}
                title={!works ? 'Not a working day' : undefined}
                onMouseDown={(e) => {
                  if (e.button !== 0) return
                  const box = e.currentTarget.getBoundingClientRect()
                  const half = e.clientX < box.left + box.width / 2 ? 'am' : 'pm'
                  press.current = { iso, half, base: person.holidays, clear: off.am && off.pm, dragged: false }
                }}
                onMouseEnter={() => dragTo(iso)}
                // From the keyboard there are no halves to aim at: flip the whole day.
                onClick={(e) => {
                  if (e.detail === 0)
                    onChange(setDayOff(person.holidays, iso, off.am || off.pm ? null : { am: true, pm: true }))
                }}
              >
                {works && (
                  <i
                    className={`am ${off.am ? 'on' : ''} ${joinsLeft ? '' : 'cap-l'} ${off.pm ? '' : 'cap-r'}`}
                    title="Morning"
                    aria-hidden="true"
                  >
                    AM
                  </i>
                )}
                {works && (
                  <i
                    className={`pm ${off.pm ? 'on' : ''} ${off.am ? '' : 'cap-l'} ${joinsRight ? '' : 'cap-r'}`}
                    title="Afternoon"
                    aria-hidden="true"
                  >
                    PM
                  </i>
                )}
                <span>{i + 1}</span>
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  return (
    <div className="cal">
      <div className="cal-nav">
        <button type="button" className="icon-btn" onClick={() => step(-1)} aria-label="Earlier months" title="Earlier">
          <Icon name="chevronLeft" />
        </button>
        <button type="button" className="icon-btn" onClick={() => step(1)} aria-label="Later months" title="Later">
          <Icon name="chevronRight" />
        </button>
      </div>
      <ul className="cal-key" aria-label="How time off is shown">
        <li>
          <span className="cal-swatch">
            <i className="on" />
            <i />
          </span>{' '}
          Morning off
        </li>
        <li>
          <span className="cal-swatch">
            <i />
            <i className="on" />
          </span>{' '}
          Afternoon off
        </li>
        <li>
          <span className="cal-swatch">
            <i className="on" />
            <i className="on" />
          </span>{' '}
          Whole day off
        </li>
      </ul>
      <div className="cal-months">
        {month(0)}
        {month(1)}
      </div>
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
    <div className={`acc ${expanded ? 'open' : ''}`}>
      <button type="button" className="acc-head" onClick={onToggle} aria-expanded={expanded}>
        <Avatar name={person.name} color={color} size="lg" />
        <span className="acc-main">
          <span className={`acc-title ${person.name ? '' : 'placeholder'}`} style={{ display: 'block' }}>
            {person.name || 'New person'}
          </span>
          <span className="acc-sub">
            <WeekDots value={person.weeklySchedule} />
            {person.weeklySchedule.length} days a week
            {totalHolidayDays > 0 && <span>· {fmtDayCount(totalHolidayDays)} off booked</span>}
          </span>
        </span>
        <span className="acc-chev">
          <Icon name="chevronDown" />
        </span>
      </button>

      {expanded && (
        <div className="acc-body">
          <label className="field">
            <span className="field-label">Name</span>
            <input
              className="input"
              style={{ maxWidth: 360 }}
              value={person.name}
              onChange={(e) => onChange({ ...person, name: e.target.value })}
              placeholder="e.g. Ben W-S"
              autoFocus={!person.name}
            />
          </label>
          <div className="field">
            <span className="field-label">Usual working week</span>
            <WeekdayPicker
              value={person.weeklySchedule}
              onChange={(next) => onChange({ ...person, weeklySchedule: next })}
            />
          </div>
          <div className="field">
            <span className="field-label">
              Time off
              {sorted.length > 0 && <span className="opt">{fmtDayCount(totalHolidayDays)} of work</span>}
            </span>
            <TimeOffCalendar person={person} onChange={(holidays) => onChange({ ...person, holidays })} />
            <div className="helper" style={{ marginTop: 0 }}>
              Point at a day and click <b>AM</b> or <b>PM</b> to take that half off; click it again to give it back.
              Drag across days to take them off whole.
            </div>
          </div>
          <div className="acc-foot">
            <ConfirmButton className="btn danger sm" confirmLabel="Click again to remove" onConfirm={onRemove}>
              <Icon name="trash" /> Remove person
            </ConfirmButton>
          </div>
        </div>
      )}
    </div>
  )
}

function BulkAddPanel({
  people,
  onApply,
  onClose,
}: {
  people: Person[]
  onApply: (range: DateRange, personIds: string[]) => void
  onClose: () => void
}) {
  const [range, setRange] = useState<DateRange>({ start: todayISO(), end: todayISO() })
  const [selected, setSelected] = useState<Set<string>>(() => new Set(people.map((p) => p.id)))

  function toggle(id: string) {
    const next = new Set(selected)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setSelected(next)
  }
  function selectAll() {
    setSelected(new Set(people.map((p) => p.id)))
  }
  function selectNone() {
    setSelected(new Set())
  }

  const allSelected = selected.size === people.length

  return (
    <section className="card" style={{ marginBottom: 'var(--s-4)' }}>
      <div className="card-head">
        <div>
          <h2>Add time off for several people</h2>
          <p>Bank holidays, company days, a team offsite — add it once.</p>
        </div>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close" title="Close">
          <Icon name="x" />
        </button>
      </div>
      <div className="field">
        <span className="field-label">Dates</span>
        <TimeOffFields range={range} onChange={setRange} />
        <div className="helper">
          {formatRange(range)}. AM/PM set where the time off starts and ends — pick PM on the first day or AM on the
          last for a half day.
        </div>
      </div>
      <div className="field">
        <span className="field-label" style={{ justifyContent: 'space-between' }}>
          Who
          <button type="button" className="btn ghost sm" onClick={allSelected ? selectNone : selectAll}>
            {allSelected ? 'Clear all' : 'Select all'}
          </button>
        </span>
        <div className="people-checklist">
          {people.map((p, i) => (
            <label key={p.id} className={`people-check ${selected.has(p.id) ? 'checked' : ''}`}>
              <input type="checkbox" checked={selected.has(p.id)} onChange={() => toggle(p.id)} />
              <Avatar name={p.name} color={personColor(i)} />
              <span className="who">
                <span className="name" style={{ display: 'block' }}>
                  {p.name || 'Unnamed'}
                </span>
              </span>
              <span className="tick">
                <Icon name="check" size={12} />
              </span>
            </label>
          ))}
        </div>
      </div>
      <div className="btn-row" style={{ justifyContent: 'flex-end' }}>
        <button type="button" className="btn ghost" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => onApply(range, [...selected])}
          disabled={selected.size === 0}
        >
          Add for {selected.size} {selected.size === 1 ? 'person' : 'people'}
        </button>
      </div>
    </section>
  )
}

export function PeopleEditorPage() {
  const [people, setPeople] = useState<Person[]>([])
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [savedFlash, setSavedFlash] = useState(false)
  const [bulkOpen, setBulkOpen] = useState(false)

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

  function applyBulkHoliday(range: DateRange, ids: string[]) {
    const idSet = new Set(ids)
    const updated = people.map((p) => (idSet.has(p.id) ? { ...p, holidays: sortHolidays([...p.holidays, range]) } : p))
    setPeople(updated)
    for (const p of updated) if (idSet.has(p.id)) upsertPerson(p)
    setBulkOpen(false)
    flashSaved()
  }

  return (
    <main className="container narrow">
      <div className="page-head">
        <div>
          <h1>People</h1>
          <div className="lede">
            Each person's working week and time off. Dashboards use these to work out how much capacity the team really
            has.
          </div>
        </div>
        <div className="btn-row">
          {people.length > 0 && !bulkOpen && (
            <button className="btn secondary" onClick={() => setBulkOpen(true)}>
              <Icon name="calendar" /> Add shared time off
            </button>
          )}
          <button className="btn" onClick={add}>
            <Icon name="plus" /> Add person
          </button>
        </div>
      </div>

      {bulkOpen && people.length > 0 && (
        <BulkAddPanel people={people} onApply={applyBulkHoliday} onClose={() => setBulkOpen(false)} />
      )}

      {people.length === 0 ? (
        <div className="empty">
          <span className="empty-icon">
            <Icon name="users" size={20} />
          </span>
          <strong>No people yet</strong>
          <div>Add your team so dashboards can measure progress against real capacity.</div>
          <button className="btn" onClick={add}>
            <Icon name="plus" /> Add your first person
          </button>
        </div>
      ) : (
        <>
          {people.map((p, i) => (
            <PersonCard
              key={p.id}
              person={p}
              color={personColor(i)}
              expanded={expandedId === p.id}
              onToggle={() => setExpandedId(expandedId === p.id ? null : p.id)}
              onChange={update}
              onRemove={() => remove(p.id)}
            />
          ))}
          <div style={{ marginTop: 'var(--s-4)' }}>
            <SaveState flash={savedFlash} />
          </div>
        </>
      )}
    </main>
  )
}
