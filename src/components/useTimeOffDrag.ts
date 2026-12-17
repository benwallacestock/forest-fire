import type { MouseEvent } from 'react'
import { useEffect, useRef } from 'react'
import type { DateRange } from '../lib/date/ranges'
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
 * Booking time off with the mouse, on anything that draws a day as two halves. A click flips the
 * half it lands on. A drag books everything from the half the press began on to the half it is over
 * now (or, starting on a half that's already off, gives those back). Put `begin` on a day's
 * mousedown and `move` on its mousemove.
 */
export function useTimeOffDrag() {
  // A press in progress: whose time off, the half it began on, the time off as it was then, whether it
  // is giving time back, the half it was last over, and whether it has left the half it began on.
  const press = useRef<{
    person: Person
    iso: string
    half: Half
    clear: boolean
    over: string
    dragged: boolean
    onChange: (holidays: DateRange[]) => void
  } | null>(null)

  useEffect(() => {
    const up = () => {
      const p = press.current
      press.current = null
      if (!p || p.dragged) return
      // A plain click: flip the half that was clicked.
      const off = halvesOff(p.person.holidays, p.iso)
      p.onChange(setDayOff(p.person.holidays, p.iso, { ...off, [p.half]: !off[p.half] }))
    }
    window.addEventListener('mouseup', up)
    return () => window.removeEventListener('mouseup', up)
  }, [])

  function begin(e: MouseEvent<HTMLElement>, person: Person, iso: string, onChange: (holidays: DateRange[]) => void) {
    if (e.button !== 0) return
    const half = halfAt(e)
    const clear = halvesOff(person.holidays, iso)[half]
    press.current = { person, iso, half, clear, over: iso + half, dragged: false, onChange }
  }

  function move(e: MouseEvent<HTMLElement>, person: Person, iso: string) {
    const p = press.current
    // A drag stays with the person it began on.
    if (!p || p.person.id !== person.id) return
    const half = halfAt(e)
    if (p.over === iso + half) return
    p.over = iso + half
    p.dragged = true
    // The stretch runs from the earlier of the two halves to the later, whichever way the drag went.
    const [from, to] = p.iso + p.half <= iso + half ? [p, { iso, half }] : [{ iso, half }, p]
    const base = p.person.holidays
    let next = base
    for (const d of daysBetween(from.iso, to.iso)) {
      if (!p.person.weeklySchedule.includes(new Date(`${d}T00:00:00`).getDay())) continue
      const was = halvesOff(base, d)
      const am = d !== from.iso || from.half === 'am'
      const pm = d !== to.iso || to.half === 'pm'
      next = setDayOff(next, d, { am: am ? !p.clear : was.am, pm: pm ? !p.clear : was.pm })
    }
    p.onChange(next)
  }

  return { begin, move }
}
