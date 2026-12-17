import { useMemo, useState } from 'react'
import { halvesOff } from '../lib/date/ranges'
import { toISO } from '../lib/date/working-days'
import type { Person } from '../lib/people/types'
import { Avatar, Button, Card, cx, Icon, IconButton } from './ui'

const WEEKS = 6

/** The Monday of the week a date falls in. */
function mondayOf(d: Date): Date {
  const out = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  out.setDate(out.getDate() - ((out.getDay() + 6) % 7))
  return out
}

const SHORT: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }
const LONG: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }

/**
 * Everyone's time off side by side: a row each, a column a day, six weeks at a time. It is for
 * reading, not editing: a person's name opens their own calendar below, where halves can be aimed at.
 */
export function TeamTimeline({
  people,
  colorOf,
  onOpen,
}: {
  people: Person[]
  colorOf: (index: number) => string
  onOpen: (id: string) => void
}) {
  const [start, setStart] = useState(() => mondayOf(new Date()))
  const today = toISO(new Date())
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

  // The name column, then a column a day. Monday's column carries the gap between weeks.
  const grid = 'grid grid-cols-[132px_repeat(42,minmax(0,1fr))] items-center gap-x-px'
  const weekGap = (i: number) => i % 7 === 0 && i > 0 && 'ml-1.5'

  return (
    <Card className="mb-4 p-5!">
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
        <div className="min-w-[620px] space-y-1">
          {/* Each week named by its Monday. */}
          <div className={grid} aria-hidden="true">
            <span />
            {days.map(({ iso, date }, i) =>
              i % 7 === 0 ? (
                <span
                  key={iso}
                  className={cx('col-span-7 pb-1 text-2xs font-semibold text-muted tabular-nums', weekGap(i))}
                >
                  {date.toLocaleDateString('en-GB', SHORT)}
                </span>
              ) : null,
            )}
          </div>

          {people.map((p, pi) => {
            const color = colorOf(pi)
            return (
              <div key={p.id} className={grid}>
                <button
                  type="button"
                  className="group flex min-w-0 items-center gap-2 rounded-xs border-0 bg-transparent py-0.5 pr-2 text-left text-sm font-semibold hover:text-accent"
                  onClick={() => onOpen(p.id)}
                  title="Open their calendar"
                >
                  <Avatar name={p.name} color={color} size="sm" />
                  <span className={cx('truncate', !p.name && 'text-faint')}>{p.name || 'New person'}</span>
                </button>
                {days.map(({ iso, dow, date }, i) => {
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
                  return (
                    <span
                      key={iso}
                      role="img"
                      aria-label={`${label}: ${state}`}
                      title={`${p.name || 'New person'} · ${label}: ${state}`}
                      className={cx(
                        'flex h-6 overflow-hidden rounded-[3px]',
                        weekGap(i),
                        works ? 'bg-sunken' : 'bg-sunken/40',
                        // Drawn inside the cell, so one row's marker doesn't run into the next.
                        iso === today && 'outline-2 -outline-offset-2 outline-text',
                      )}
                    >
                      {/* The morning on the left, the afternoon on the right, as on their own calendar. */}
                      <i className="flex-1" style={off.am ? { background: color } : undefined} />
                      <i className="flex-1" style={off.pm ? { background: color } : undefined} />
                    </span>
                  )
                })}
              </div>
            )
          })}

          {/* How many are in each day: a taller bar is more people. */}
          <div className={cx(grid, 'items-end! border-t border-border pt-2')}>
            <span className="self-center text-xs text-muted">People in</span>
            {days.map(({ iso, date }, i) => (
              <span
                key={iso}
                className={cx('flex h-5 items-end', weekGap(i))}
                title={`${date.toLocaleDateString('en-GB', LONG)}: ${inEachDay[i]} in`}
              >
                <i
                  className={cx('w-full rounded-[2px]', inEachDay[i] > 0 ? 'bg-faint' : 'bg-transparent')}
                  style={{ height: `${(inEachDay[i] / mostIn) * 100}%` }}
                />
              </span>
            ))}
          </div>
        </div>
      </div>

      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted" aria-label="How to read this">
        <li className="inline-flex items-center gap-1.5">
          <i className="h-3 w-3.5 rounded-[3px] bg-muted" /> Off
        </li>
        <li className="inline-flex items-center gap-1.5">
          <span className="flex h-3 w-3.5 overflow-hidden rounded-[3px] bg-sunken">
            <i className="flex-1 bg-muted" />
            <i className="flex-1" />
          </span>{' '}
          Half day
        </li>
        <li className="inline-flex items-center gap-1.5">
          <i className="h-3 w-3.5 rounded-[3px] bg-sunken/40 shadow-[inset_0_0_0_1px_var(--color-border)]" /> Not a
          working day
        </li>
        <li className="inline-flex items-center gap-1.5">
          <i className="h-3 w-3.5 rounded-[3px] bg-sunken outline-2 -outline-offset-2 outline-text" /> Today
        </li>
      </ul>
    </Card>
  )
}
