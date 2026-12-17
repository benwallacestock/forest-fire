import { useMemo } from 'react'
import type { ISODate } from '../lib/date/working-days'
import { fmtDay, Icon } from './ui'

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
    <div className={`scrubber ${isNow ? '' : 'past'}`} role="group" aria-label="Look back through past days">
      <div className="scrubber-label">
        <span className="k">{isNow ? 'Showing latest' : 'Looking back at'}</span>
        <span className="v num">{label}</span>
      </div>
      <div className="scrubber-steps">
        <button
          type="button"
          className="icon-btn"
          onClick={() => onChange(selectable[idx - 1])}
          disabled={idx === 0}
          aria-label="Previous day"
          title="Previous day"
        >
          <Icon name="chevronLeft" />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={() => onChange(selectable[idx + 1])}
          disabled={isNow}
          aria-label="Next day"
          title="Next day"
        >
          <Icon name="chevronRight" />
        </button>
      </div>
      <input
        type="range"
        className="scrubber-input"
        style={{ '--fill': `${fill}%` } as React.CSSProperties}
        min={0}
        max={last}
        step={1}
        value={idx}
        onChange={(e) => onChange(selectable[parseInt(e.target.value, 10)])}
        aria-label="Day"
        aria-valuetext={label}
      />
      <button type="button" className="btn secondary sm" onClick={() => onChange(resetTo)} disabled={isNow}>
        Back to today
      </button>
    </div>
  )
}
