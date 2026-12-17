import { useMemo, useState } from 'react'
import { halvesOff } from '../lib/date/ranges'
import { toISO } from '../lib/date/working-days'
import type { Person } from '../lib/people/types'
import { Avatar, Button, Card, cx, Icon, IconButton, personColors } from './ui'
import { useTimeOffDrag } from './useTimeOffDrag'

const WEEKS = 6
// Indexed by Date.getDay().
const DAY_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

/** The Monday of the week a date falls in. */
function mondayOf(d: Date): Date {
  const out = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  out.setDate(out.getDate() - ((out.getDay() + 6) % 7))
  return out
}

const SHORT: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }
const LONG: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }

/**
 * Everyone's time off side by side: a row each, a column a day, six weeks at a time. Each day is two
 * halves, filled when the person is in and empty when they're off: click one to take it off, drag along a row to take a stretch, and drag down the rows to take
 * the same days for several people at once. The button beside a person's name opens their name and working week.
 */
export function TeamTimeline({
  people,
  onChange,
  onOpen,
}: {
  people: Person[]
  onChange: (changed: Person[]) => void
  onOpen: (id: string) => void
}) {
  const [start, setStart] = useState(() => mondayOf(new Date()))
  const today = toISO(new Date())
  const drag = useTimeOffDrag(people, onChange)
  const colors = useMemo(() => personColors(people), [people])
  const days = useMemo(
    () =>
      Array.from({ length: WEEKS * 7 }, (_, i) => {
        const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)
        return { iso: toISO(d), dow: d.getDay(), date: d }
      }),
    [start],
  )
  const shift = (weeks: number) => setStart((s) => new Date(s.getFullYear(), s.getMonth(), s.getDate() + weeks * 7))
  const atToday = toISO(start) === toISO(mondayOf(new Date()))
  const last = days[days.length - 1].date

  // How many people are in each day (a half day counts as half), for the bottom row.
  const inEachDay = days.map(({ iso, dow }) =>
    people.reduce((n, p) => {
      if (!p.weeklySchedule.includes(dow)) return n
      const off = halvesOff(p.holidays, iso)
      return n + 1 - (off.am ? 0.5 : 0) - (off.pm ? 0.5 : 0)
    }, 0),
  )
  const mostIn = Math.max(1, ...inEachDay)

  // The name column, then a column a week; each week is seven equal days.
  const grid =
    'grid grid-cols-[204px_repeat(6,minmax(0,1fr))] items-center gap-x-2.5 max-sm:grid-cols-[136px_repeat(6,minmax(0,1fr))]'
  const week = 'grid grid-cols-7 gap-x-0.5'
  const weeks = Array.from({ length: WEEKS }, (_, w) =>
    days.slice(w * 7, w * 7 + 7).map((d, i) => ({ ...d, i: w * 7 + i })),
  )

  return (
    <Card className="p-5!">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 className="text-lg font-semibold tracking-tight">Who's off when</h2>
        <div className="flex items-center gap-1">
          {!atToday && (
            <Button variant="ghost" size="sm" onClick={() => setStart(mondayOf(new Date()))}>
              Today
            </Button>
          )}
          <IconButton onClick={() => shift(-2)} aria-label="Two weeks earlier" title="Earlier">
            <Icon name="chevronLeft" />
          </IconButton>
          <span className="min-w-[132px] text-center text-sm font-semibold tabular-nums">
            {start.toLocaleDateString('en-GB', SHORT)} – {last.toLocaleDateString('en-GB', SHORT)}
          </span>
          <IconButton onClick={() => shift(2)} aria-label="Two weeks later" title="Later">
            <Icon name="chevronRight" />
          </IconButton>
        </div>
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-[760px] space-y-1.5 select-none">
          {/* Each week named by its Monday, over the days' initials. */}
          <div className={grid} aria-hidden="true">
            <span />
            {weeks.map((w) => (
              <div key={w[0].iso}>
                <div className="pb-1 text-xs font-semibold text-muted tabular-nums">
                  {w[0].date.toLocaleDateString('en-GB', SHORT)}
                </div>
                <div className={week}>
                  {w.map(({ iso, dow }) => (
                    <span
                      key={iso}
                      className={cx(
                        'text-center text-2xs font-semibold',
                        iso === today ? 'text-accent' : dow === 0 || dow === 6 ? 'text-faint/60' : 'text-faint',
                      )}
                    >
                      {DAY_INITIALS[dow]}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {people.map((p, pi) => {
            const color = colors[p.id]
            return (
              <div key={p.id} className={grid}>
                <div className="flex min-w-0 items-center gap-1">
                  <span className="flex min-w-0 flex-1 items-center gap-2 text-sm font-semibold">
                    <Avatar name={p.name} color={color} size="sm" />
                    <span className={cx('truncate', !p.name && 'text-faint')}>{p.name || 'New person'}</span>
                  </span>
                  <IconButton onClick={() => onOpen(p.id)} aria-label={`Edit ${p.name || 'this person'}`} title="Edit">
                    <Icon name="more" />
                  </IconButton>
                </div>
                {weeks.map((w) => (
                  <div key={w[0].iso} className={week}>
                    {w.map(({ iso, dow, date }) => {
                      const works = p.weeklySchedule.includes(dow)
                      const off = works ? halvesOff(p.holidays, iso) : { am: false, pm: false }
                      const label = date.toLocaleDateString('en-GB', LONG)
                      const state = !works
                        ? 'not a working day'
                        : off.am && off.pm
                          ? 'off'
                          : off.am
                            ? 'morning off'
                            : off.pm
                              ? 'afternoon off'
                              : 'in'
                      // A half that's worked is filled in the person's colour; time off is the gap. Either picks
                      // itself out under the pointer.
                      const half = (isOff: boolean) =>
                        cx(
                          'flex-1 transition-[opacity,background-color] duration-80',
                          works && (isOff ? 'hover:bg-border-strong' : 'hover:opacity-60'),
                        )
                      const fill = (isOff: boolean) => (works && !isOff ? { background: color } : undefined)
                      return (
                        <span
                          key={iso}
                          role="img"
                          aria-label={`${label}: ${state}`}
                          title={`${label}: ${state}`}
                          className={cx(
                            'flex h-7 overflow-hidden rounded-xs',
                            works ? 'cursor-pointer bg-sunken' : 'bg-transparent',
                            // Drawn inside the cell, so one row's marker doesn't run into the next.
                            iso === today && 'outline-2 -outline-offset-2 outline-text',
                          )}
                          onMouseDown={works ? (e) => drag.begin(e, pi, iso) : undefined}
                          onMouseMove={(e) => drag.move(e, pi, iso)}
                        >
                          {/* The morning on the left, the afternoon on the right. */}
                          <i className={half(off.am)} style={fill(off.am)} />
                          <i className={half(off.pm)} style={fill(off.pm)} />
                        </span>
                      )
                    })}
                  </div>
                ))}
              </div>
            )
          })}

          {/* How many are in each day: a taller bar is more people. */}
          <div className={cx(grid, 'border-t border-border pt-2')}>
            <span className="text-xs text-muted">People in</span>
            {weeks.map((w) => (
              <div key={w[0].iso} className={week}>
                {w.map(({ iso, date, i }) => (
                  <span
                    key={iso}
                    className="flex h-5 items-end"
                    title={`${date.toLocaleDateString('en-GB', LONG)}: ${inEachDay[i]} in`}
                  >
                    <i
                      className={cx('w-full rounded-[2px]', inEachDay[i] > 0 ? 'bg-faint' : 'bg-transparent')}
                      style={{ height: `${(inEachDay[i] / mostIn) * 100}%` }}
                    />
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      <p className="mt-4 text-xs text-muted">
        Click the left half of a day for the morning or the right half for the afternoon. Drag along a row to take a
        stretch off, or down the rows to take the same days for several people. Start on time that's already off to give
        it back.
      </p>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted" aria-label="How to read this">
        <li className="inline-flex items-center gap-1.5">
          <i className="h-3 w-3.5 rounded-[3px] bg-muted" /> In
        </li>
        <li className="inline-flex items-center gap-1.5">
          <i className="h-3 w-3.5 rounded-[3px] bg-sunken" /> Off
        </li>
        <li className="inline-flex items-center gap-1.5">
          <span className="flex h-3 w-3.5 overflow-hidden rounded-[3px] bg-sunken">
            <i className="flex-1" />
            <i className="flex-1 bg-muted" />
          </span>{' '}
          Morning off
        </li>
        <li className="inline-flex items-center gap-1.5">
          <i className="h-3 w-3.5 rounded-[3px] bg-sunken outline-2 -outline-offset-2 outline-text" /> Today
        </li>
      </ul>
    </Card>
  )
}
