import { useMemo } from 'react'
import type { ISODate } from '../lib/date/working-days'
import { Button, cx, fmtDay, Icon, IconButton } from './ui'

interface Props {
  /** All selectable days in chronological order — pass the chart's `days` array. */
  days: ISODate[]
  /** Currently selected day. */
  value: ISODate
  onChange: (day: ISODate) => void
  /** "Reset" button restores to this day (typically today). Max selectable is also this. */
  resetTo: ISODate
}

export function TimeScrubber({ days, value, onChange, resetTo }: Props) {
  // Only days up to and including `resetTo` are selectable — no scrubbing into the future.
  const selectable = useMemo(() => days.filter((d) => d <= resetTo), [days, resetTo])

  if (selectable.length === 0) return null
  let idx = selectable.indexOf(value)
  if (idx < 0) {
    for (let i = selectable.length - 1; i >= 0; i--) {
      if (selectable[i] <= value) {
        idx = i
        break
      }
    }
    if (idx < 0) idx = selectable.length - 1
  }
  const last = selectable.length - 1
  const label = fmtDay(selectable[idx], { weekday: 'short', day: 'numeric', month: 'short' })
  // `value` can be a weekend "today" that isn't on the chart; the last selectable day is the present.
  const isNow = idx === last
  const fill = last === 0 ? 100 : (idx / last) * 100

  return (
    // biome-ignore lint/a11y/useSemanticElements: a labelled group of controls, not a form's fieldset
    <div
      className={cx(
        'mt-3 flex items-center gap-3 rounded-md border py-2 pr-3 pl-4 shadow-sm max-sm:flex-wrap',
        isNow ? 'border-border bg-surface' : 'border-accent-border bg-accent-soft',
      )}
      role="group"
      aria-label="Look back through past days"
    >
      <div className="flex min-w-32 flex-col leading-[1.3]">
        <span className="text-2xs font-semibold text-muted">{isNow ? 'Showing latest' : 'Looking back at'}</span>
        <span className="text-base font-semibold tabular-nums">{label}</span>
      </div>
      <div className="flex gap-0.5">
        <IconButton
          onClick={() => onChange(selectable[idx - 1])}
          disabled={idx === 0}
          aria-label="Previous day"
          title="Previous day"
        >
          <Icon name="chevronLeft" />
        </IconButton>
        <IconButton
          onClick={() => onChange(selectable[idx + 1])}
          disabled={isNow}
          aria-label="Next day"
          title="Next day"
        >
          <Icon name="chevronRight" />
        </IconButton>
      </div>
      <input
        type="range"
        className="slider min-w-20 flex-1 max-sm:order-3 max-sm:basis-full"
        style={{ '--fill': `${fill}%` } as React.CSSProperties}
        min={0}
        max={last}
        step={1}
        value={idx}
        onChange={(e) => onChange(selectable[parseInt(e.target.value, 10)])}
        aria-label="Day"
        aria-valuetext={label}
      />
      <Button variant="secondary" size="sm" onClick={() => onChange(resetTo)} disabled={isNow}>
        Back to today
      </Button>
    </div>
  )
}
