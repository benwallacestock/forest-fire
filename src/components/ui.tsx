import { type ReactNode, useEffect, useRef, useState } from 'react'
import type { Rag } from '../lib/dashboard/types'
import { fromISO, type ISODate } from '../lib/date/working-days'

/* Small shared presentational pieces — icons, avatars, and the form controls
   that more than one page uses. */

const ICON_PATHS = {
  plus: 'M8 3.5v9M3.5 8h9',
  check: 'M3.5 8.5l3 3 6-7',
  x: 'M4 4l8 8M12 4l-8 8',
  lock: 'M4 7.5h8v6H4zM5.75 7.5V5.25a2.25 2.25 0 0 1 4.5 0V7.5',
  chevronDown: 'M4 6l4 4 4-4',
  chevronLeft: 'M10 4L6 8l4 4',
  chevronRight: 'M6 4l4 4-4 4',
  arrowLeft: 'M13 8H3M7 4L3 8l4 4',
  arrowRight: 'M3 8h10M9 4l4 4-4 4',
  refresh: 'M13 8a5 5 0 1 1-1.5-3.6M13 2.5v3h-3',
  edit: 'M11 2.5l2.5 2.5L6 12.5l-3 .5.5-3z',
  trash: 'M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.5 8.5h6l.5-8.5',
  copy: 'M5.5 5.5v-3h8v8h-3M2.5 5.5h8v8h-8z',
  download: 'M8 2.5v8M4.5 7.5L8 11l3.5-3.5M3 13.5h10',
  calendar: 'M2.5 4h11v9.5h-11zM2.5 7h11M5.5 2.5v3M10.5 2.5v3',
  users:
    'M6 7.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM1.5 13.5c0-2.2 2-3.5 4.5-3.5s4.5 1.3 4.5 3.5M10.5 7.3a2.3 2.3 0 0 0 0-4.6M12 10.3c1.5.4 2.5 1.5 2.5 3.2',
  chart: 'M2.5 13.5h11M4 11l3-4 2.5 2 3.5-5.5',
  alert: 'M8 2.5l6 10.5H2zM8 6.5v3M8 11.2v.3',
  clock: 'M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12zM8 4.5V8l2.5 1.5',
  search: 'M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10zM10.6 10.6l3 3',
  target: 'M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12zM8 10.6a2.6 2.6 0 1 0 0-5.200 2.6 2.6 0 0 0 0 5.2z',
  flame:
    'M8 14c2.5 0 4.5-1.8 4.5-4.4 0-2-1.2-3.2-2.2-4.4C9.4 4.1 8.8 3 8.6 1.8 6.6 3 5.6 4.900 5.800 6.800 5 6.500 4.500 5.800 4.400 5.100 3.600 6.200 3.500 7.600 3.500 9.600 3.500 12.200 5.500 14 8 14z',
} as const

export type IconName = keyof typeof ICON_PATHS

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={ICON_PATHS[name]} />
    </svg>
  )
}

/** Categorical colours for people — fixed order, assigned by position in the People list. */
export const PERSON_COLORS = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948']
export function personColor(index: number): string {
  return PERSON_COLORS[((index % PERSON_COLORS.length) + PERSON_COLORS.length) % PERSON_COLORS.length]
}

function initials(name: string): string {
  const parts = name
    .trim()
    .split(/[\s-]+/)
    .filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

export function Avatar({ name, color, size }: { name: string; color: string; size?: 'sm' | 'lg' }) {
  return (
    <span className={`avatar ${size ?? ''}`} style={{ background: color }} title={name || 'Unnamed'} aria-hidden="true">
      {initials(name)}
    </span>
  )
}

export function AvatarStack({ people, max = 5 }: { people: { name: string; color: string }[]; max?: number }) {
  const shown = people.slice(0, max)
  const extra = people.length - shown.length
  return (
    <span className="avatar-stack" aria-label={`${people.length} ${people.length === 1 ? 'person' : 'people'}`}>
      {shown.map((p, i) => (
        <Avatar key={i} name={p.name} color={p.color} size="sm" />
      ))}
      {extra > 0 && <span className="avatar sm more">+{extra}</span>}
    </span>
  )
}

export const RAG_LABEL: Record<Rag, string> = {
  green: 'On track',
  amber: 'At risk',
  red: 'Behind plan',
}

export function RagBadge({ rag, size }: { rag: Rag | null; size?: 'lg' }) {
  if (!rag) return <span className={`rag rag-none ${size ?? ''}`}>No data yet</span>
  return <span className={`rag rag-${rag} ${size ?? ''}`}>{RAG_LABEL[rag]}</span>
}

/** Shipped vs expected: solid fill = shipped, tint = in flight, tick = where capacity says we should be. */
export function ProgressBar({
  actualPct,
  expectedPct,
  inFlightPct,
  rag,
  size,
}: {
  actualPct: number
  expectedPct: number
  inFlightPct?: number
  rag: Rag
  size?: 'lg'
}) {
  const clamp = (n: number) => Math.max(0, Math.min(100, n))
  return (
    <div
      className={`progress bar-${rag} ${size ?? ''}`}
      role="img"
      aria-label={`${Math.round(actualPct)}% shipped, ${Math.round(expectedPct)}% expected by now`}
    >
      {inFlightPct != null && <div className="progress-flight" style={{ width: `${clamp(inFlightPct)}%` }} />}
      <div className="progress-fill" style={{ width: `${clamp(actualPct)}%` }} />
      <div className="progress-mark" style={{ left: `${clamp(expectedPct)}%` }} />
    </div>
  )
}

/** A points / days figure for display: at most 2 decimal places, no trailing zeros (2, 0.25, 16.8). */
export function fmtNum(n: number): string {
  return String(Math.round(n * 100) / 100)
}

export function fmtDay(iso: ISODate, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }): string {
  try {
    return fromISO(iso).toLocaleDateString('en-GB', opts)
  } catch {
    return iso
  }
}

// Monday-first display order; values stay 0=Sun … 6=Sat to match `Date.getDay()`.
const DOW_ORDER = [1, 2, 3, 4, 5, 6, 0]
const DOW_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const DOW_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export function WeekdayPicker({
  value,
  onChange,
  size,
}: {
  value: number[]
  onChange: (next: number[]) => void
  size?: 'sm'
}) {
  function toggle(dow: number) {
    onChange(value.includes(dow) ? value.filter((d) => d !== dow) : [...value, dow].sort())
  }
  return (
    <div className={`dow-row ${size ?? ''}`} role="group" aria-label="Working days of the week">
      {DOW_ORDER.map((dow) => (
        <button
          key={dow}
          type="button"
          className={`dow-chip ${value.includes(dow) ? 'on' : ''}`}
          onClick={() => toggle(dow)}
          aria-pressed={value.includes(dow)}
          aria-label={DOW_LONG[dow]}
          title={DOW_LONG[dow]}
        >
          {size === 'sm' ? DOW_SHORT[dow][0] : DOW_SHORT[dow]}
        </button>
      ))}
    </div>
  )
}

/** Read-only Mon→Sun dots summarising a weekly schedule. */
export function WeekDots({ value }: { value: number[] }) {
  return (
    <span className="week-dots" aria-hidden="true">
      {DOW_ORDER.map((dow) => (
        <i key={dow} className={value.includes(dow) ? 'on' : ''} />
      ))}
    </span>
  )
}

/** Start → end as a single control. Keeps end >= start. */
export function DateRangeInput({
  start,
  end,
  onChange,
  size,
  startLabel = 'Start date',
  endLabel = 'End date',
  startExtra,
  endExtra,
}: {
  start: ISODate
  end: ISODate
  onChange: (next: { start: ISODate; end: ISODate }) => void
  size?: 'sm'
  startLabel?: string
  endLabel?: string
  /** Rendered inside the control right after each date — e.g. an AM/PM toggle. */
  startExtra?: ReactNode
  endExtra?: ReactNode
}) {
  return (
    <span className={`date-range ${size ?? ''}`}>
      <input
        type="date"
        value={start}
        aria-label={startLabel}
        onChange={(e) => {
          const v = e.target.value
          if (!v) return
          onChange({ start: v, end: end < v ? v : end })
        }}
      />
      {startExtra}
      <span className="sep">
        <Icon name="arrowRight" size={14} />
      </span>
      <input
        type="date"
        value={end}
        min={start}
        aria-label={endLabel}
        onChange={(e) => {
          const v = e.target.value
          if (!v) return
          // Never move the start from here: browsers fire change on half-typed dates
          // (year "0002"), and following those down would wreck the start.
          onChange({ start, end: v })
        }}
      />
      {endExtra}
    </span>
  )
}

/** A small either/or control — a row of options where exactly one is on. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  size,
}: {
  value: T
  options: { value: T; label: string; title?: string }[]
  onChange: (next: T) => void
  label: string
  size?: 'mini'
}) {
  return (
    <span className={`seg ${size ?? ''}`} role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={o.value === value ? 'on' : ''}
          aria-pressed={o.value === value}
          title={o.title}
          onClick={() => {
            if (o.value !== value) onChange(o.value)
          }}
        >
          {o.label}
        </button>
      ))}
    </span>
  )
}

/** "Saved" indicator for autosaving pages — always present, flashes green on save. */
export function SaveState({ flash }: { flash: boolean }) {
  return (
    <span className={`save-state ${flash ? 'flash' : ''}`} role="status">
      <Icon name="check" size={14} />
      {flash ? 'Saved' : 'Changes save automatically'}
    </span>
  )
}

/** Destructive action that asks once more in place: first click arms it, second confirms. */
export function ConfirmButton({
  onConfirm,
  children,
  confirmLabel = 'Click again to confirm',
  className = 'btn danger',
}: {
  onConfirm: () => void
  children: ReactNode
  confirmLabel?: string
  className?: string
}) {
  const [armed, setArmed] = useState(false)
  const timer = useRef<number | null>(null)
  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current)
    },
    [],
  )

  function disarm() {
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = null
    setArmed(false)
  }
  function onClick() {
    if (armed) {
      disarm()
      onConfirm()
      return
    }
    setArmed(true)
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(disarm, 3000)
  }
  return (
    <button type="button" className={`${className} ${armed ? 'armed' : ''}`} onClick={onClick} onBlur={disarm}>
      {armed ? confirmLabel : children}
    </button>
  )
}

const LINE_COLORS = ['#1c1917', '#78716c', ...PERSON_COLORS]

/** A colour swatch that opens a small palette — closes on click-away or Escape, unlike the system picker. */
export function ColorPicker({
  value,
  onChange,
  label,
}: {
  value: string
  onChange: (next: string) => void
  label: string
}) {
  const [open, setOpen] = useState(false)
  const [hex, setHex] = useState(value)
  const rootRef = useRef<HTMLSpanElement | null>(null)
  useEffect(() => setHex(value), [value])
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  return (
    <span
      className="color-picker"
      ref={rootRef}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation()
          setOpen(false)
        }
      }}
    >
      <button
        type="button"
        className="swatch"
        style={{ background: value }}
        aria-label={`${label}: ${value}`}
        aria-expanded={open}
        title={label}
        onClick={() => setOpen((o) => !o)}
      />
      {open && (
        <div className="color-pop" role="dialog" aria-label={label}>
          <div className="swatches">
            {LINE_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                className="swatch"
                style={{ background: c }}
                aria-label={c}
                aria-pressed={c.toLowerCase() === value.toLowerCase()}
                onClick={() => {
                  onChange(c)
                  setOpen(false)
                }}
              />
            ))}
            <label className="swatch custom" title="Pick any colour">
              <input
                type="color"
                aria-label="Pick any colour"
                value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#000000'}
                onChange={(e) => onChange(e.target.value)}
              />
            </label>
          </div>
          <input
            className="input mono"
            value={hex}
            aria-label="Hex colour"
            spellCheck={false}
            maxLength={7}
            onChange={(e) => {
              const v = e.target.value.trim()
              setHex(v)
              if (/^#[0-9a-f]{6}$/i.test(v)) onChange(v)
            }}
          />
        </div>
      )}
    </span>
  )
}
