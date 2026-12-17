import { useEffect, useState } from 'react'
import type { DateRange } from '../lib/date/ranges'
import { workingDaysOff } from '../lib/people/capacity'
import type { Person } from '../lib/people/types'
import { deletePerson, loadPeople, upsertPerson } from '../lib/storage/local-storage'
import { TeamTimeline } from './TeamTimeline'
import {
  Button,
  ConfirmButton,
  Container,
  EmptyState,
  Field,
  fmtNum,
  Helper,
  Icon,
  Input,
  Modal,
  PageHead,
  personColor,
  SaveState,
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

/** One person's name and working week, in a dialog. Their time off is booked on the timeline. */
function PersonDialog({
  person,
  onChange,
  onRemove,
  onClose,
}: {
  person: Person
  onChange: (p: Person) => void
  onRemove: () => void
  onClose: () => void
}) {
  const daysOff = person.holidays.reduce((sum, r) => sum + workingDaysOff(person, r), 0)
  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      size="sm"
      title={person.name || 'New person'}
      description={daysOff > 0 ? `${fmtDayCount(daysOff)} off booked` : 'No time off booked'}
    >
      <div className="space-y-6">
        <Field label="Name">
          <Input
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
          <Helper>Days outside it can't be booked off, and don't count towards capacity.</Helper>
        </Field>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
          <ConfirmButton size="sm" confirmLabel="Click again to remove" onConfirm={onRemove}>
            <Icon name="trash" /> Remove person
          </ConfirmButton>
          <Button size="sm" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </Modal>
  )
}

export function PeopleEditorPage() {
  const [people, setPeople] = useState<Person[]>([])
  const [editingId, setEditingId] = useState<string | null>(null)
  const [savedFlash, setSavedFlash] = useState(false)

  useEffect(() => {
    setPeople(loadPeople())
  }, [])

  function flashSaved() {
    setSavedFlash(true)
    window.setTimeout(() => setSavedFlash(false), 1200)
  }
  function update(changed: Person[]) {
    const next = new Map(changed.map((p) => [p.id, { ...p, holidays: sortHolidays(p.holidays) }]))
    setPeople((prev) => prev.map((x) => next.get(x.id) ?? x))
    for (const p of next.values()) upsertPerson(p)
    flashSaved()
  }
  function add() {
    const p = newPerson()
    setPeople((prev) => [...prev, p])
    setEditingId(p.id)
    upsertPerson(p)
    flashSaved()
  }
  function remove(id: string) {
    setEditingId(null)
    setPeople((prev) => prev.filter((p) => p.id !== id))
    deletePerson(id)
    flashSaved()
  }
  const editing = people.find((p) => p.id === editingId)

  return (
    <Container>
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
          <TeamTimeline people={people} colorOf={personColor} onChange={update} onOpen={setEditingId} />
          <div className="mt-4">
            <SaveState flash={savedFlash} />
          </div>
        </>
      )}

      {editing && (
        <PersonDialog
          person={editing}
          onChange={(p) => update([p])}
          onRemove={() => remove(editing.id)}
          onClose={() => setEditingId(null)}
        />
      )}
    </Container>
  )
}
