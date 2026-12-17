import type { MouseEvent } from 'react'
import { useEffect, useRef } from 'react'
import { halvesOff, setDayOff } from '../lib/date/ranges'
import { toISO } from '../lib/date/working-days'
import type { Person } from '../lib/people/types'

type Half = 'am' | 'pm'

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

/** Which half of a day the pointer is over: the morning is its left half, the afternoon its right. */
function halfAt(e: MouseEvent<HTMLElement>): Half {
  const box = e.currentTarget.getBoundingClientRect()
  return e.clientX < box.left + box.width / 2 ? 'am' : 'pm'
}

/**
 * Booking time off with the mouse on a grid of people (rows) and days (columns), each day drawn as
 * two halves. A click flips the half it lands on. A drag books a block: along a row, everything from
 * the half the press began on to the half it is over now; down the rows, the same for each person
 * between (or, starting on a half that's already off, gives all of it back). Put `begin` on a day's
 * mousedown and `move` on its mousemove, with the row the day is in.
 */
export function useTimeOffDrag(people: Person[], onChange: (changed: Person[]) => void) {
  // A press in progress: the row and half it began on, everyone as they were then, whether it is
  // giving time back, where it was last, whether it has moved, and the rows it has reached so far.
  const press = useRef<{
    row: number
    iso: string
    half: Half
    base: Person[]
    clear: boolean
    over: string
    dragged: boolean
    reached: [number, number]
  } | null>(null)
  const latest = useRef({ people, onChange })
  latest.current = { people, onChange }

  useEffect(() => {
    const up = () => {
      const p = press.current
      press.current = null
      if (!p || p.dragged) return
      // A plain click: flip the half that was clicked.
      const person = p.base[p.row]
      const off = halvesOff(person.holidays, p.iso)
      latest.current.onChange([
        { ...person, holidays: setDayOff(person.holidays, p.iso, { ...off, [p.half]: !off[p.half] }) },
      ])
    }
    window.addEventListener('mouseup', up)
    return () => window.removeEventListener('mouseup', up)
  }, [])

  function begin(e: MouseEvent<HTMLElement>, row: number, iso: string) {
    if (e.button !== 0) return
    const half = halfAt(e)
    const clear = halvesOff(people[row].holidays, iso)[half]
    press.current = {
      row,
      iso,
      half,
      base: people,
      clear,
      over: `${row}${iso}${half}`,
      dragged: false,
      reached: [row, row],
    }
  }

  function move(e: MouseEvent<HTMLElement>, row: number, iso: string) {
    const p = press.current
    if (!p) return
    const half = halfAt(e)
    if (p.over === `${row}${iso}${half}`) return
    p.over = `${row}${iso}${half}`
    p.dragged = true
    p.reached = [Math.min(p.reached[0], row), Math.max(p.reached[1], row)]
    // The stretch runs from the earlier of the two halves to the later, whichever way the drag went.
    const [from, to] = p.iso + p.half <= iso + half ? [p, { iso, half }] : [{ iso, half }, p]
    const days = daysBetween(from.iso, to.iso)
    const [top, bottom] = [Math.min(p.row, row), Math.max(p.row, row)]
    const changed: Person[] = []
    // Rows the drag reached and then left go back to how they were.
    for (let r = p.reached[0]; r <= p.reached[1]; r++) {
      const person = p.base[r]
      let next = person.holidays
      if (r >= top && r <= bottom) {
        for (const d of days) {
          if (!person.weeklySchedule.includes(new Date(`${d}T00:00:00`).getDay())) continue
          const was = halvesOff(person.holidays, d)
          const am = d !== from.iso || from.half === 'am'
          const pm = d !== to.iso || to.half === 'pm'
          next = setDayOff(next, d, { am: am ? !p.clear : was.am, pm: pm ? !p.clear : was.pm })
        }
      }
      changed.push({ ...person, holidays: next })
    }
    onChange(changed)
  }

  return { begin, move }
}
