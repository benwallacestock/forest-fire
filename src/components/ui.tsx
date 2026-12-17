import { Button as BaseButton } from '@base-ui/react/button'
import { Collapsible } from '@base-ui/react/collapsible'
import { Dialog } from '@base-ui/react/dialog'
import { Popover } from '@base-ui/react/popover'
import { Toggle } from '@base-ui/react/toggle'
import { ToggleGroup } from '@base-ui/react/toggle-group'
import { type ComponentProps, type ReactNode, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import type { Rag } from '../lib/dashboard/types'
import { fromISO, type ISODate } from '../lib/date/working-days'

/* The shared pieces every page is built from: icons, buttons, form controls,
   cards, dialogs. Styled with Tailwind utilities from the tokens in index.css;
   the interactive ones are built on Base UI. */

/** Joins class names, dropping the falsy ones. */
export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ')
}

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
  share: 'M8 10V2.5M5 5l3-3 3 3M3.5 8.5v5h9v-5',
  more: 'M3.5 8h.01M8 8h.01M12.5 8h.01',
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

// ---------- Buttons ----------

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
type ButtonSize = 'sm' | 'md' | 'lg'

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'border-accent bg-accent text-white shadow-sm not-disabled:hover:border-accent-hover not-disabled:hover:bg-accent-hover',
  secondary:
    'border-border-strong bg-surface text-text shadow-sm not-disabled:hover:border-faint not-disabled:hover:bg-surface-2',
  ghost: 'border-transparent bg-transparent text-soft not-disabled:hover:bg-sunken not-disabled:hover:text-text',
  danger:
    'border-border-strong bg-surface text-red shadow-sm not-disabled:hover:border-red/30 not-disabled:hover:bg-red-bg',
}
const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-sm',
  md: 'h-10 px-4 text-sm',
  lg: 'h-[46px] px-6 text-md',
}
const BUTTON_ICON_ONLY: Record<ButtonSize, string> = { sm: 'w-8 px-0', md: 'w-10 px-0', lg: 'w-[46px] px-0' }

/** A button's look, for a link that should look like one. */
export function buttonClass(
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'md',
  { iconOnly = false }: { iconOnly?: boolean } = {},
): string {
  return cx(
    'inline-flex shrink-0 items-center justify-center gap-2 rounded-sm border font-semibold whitespace-nowrap no-underline',
    'transition-colors duration-150 not-disabled:active:translate-y-px disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none',
    BUTTON_VARIANTS[variant],
    BUTTON_SIZES[size],
    iconOnly && BUTTON_ICON_ONLY[size],
  )
}

export interface ButtonProps extends ComponentProps<'button'> {
  variant?: ButtonVariant
  size?: ButtonSize
  /** A square button holding only an icon. Give it an aria-label. */
  iconOnly?: boolean
}

export function Button({
  variant = 'primary',
  size = 'md',
  iconOnly,
  className,
  type = 'button',
  ...props
}: ButtonProps) {
  return <BaseButton type={type} className={cx(buttonClass(variant, size, { iconOnly }), className)} {...props} />
}

/** A quiet square button holding one icon, for row actions (remove, move, close). */
export function IconButton({
  danger,
  className,
  type = 'button',
  ...props
}: ComponentProps<'button'> & { danger?: boolean }) {
  return (
    <BaseButton
      type={type}
      className={cx(
        'inline-grid size-8 shrink-0 place-items-center rounded-sm border-0 bg-transparent text-muted transition-colors duration-150',
        'disabled:cursor-not-allowed disabled:opacity-35',
        danger
          ? 'not-disabled:hover:bg-red-bg not-disabled:hover:text-red'
          : 'not-disabled:hover:bg-sunken not-disabled:hover:text-text',
        className,
      )}
      {...props}
    />
  )
}

/** Destructive action that asks once more in place: first click arms it, second confirms. */
export function ConfirmButton({
  onConfirm,
  children,
  confirmLabel = 'Click again to confirm',
  size = 'md',
  className,
}: {
  onConfirm: () => void
  children: ReactNode
  confirmLabel?: string
  size?: ButtonSize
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
    <Button
      variant="danger"
      size={size}
      className={cx(armed && 'border-red! bg-red! text-white!', className)}
      onClick={onClick}
      onBlur={disarm}
    >
      {armed ? confirmLabel : children}
    </Button>
  )
}

// ---------- Layout ----------

/** The page column under the top bar. `narrow` for forms. */
export function Container({ narrow, className, ...props }: ComponentProps<'main'> & { narrow?: boolean }) {
  return (
    <main
      className={cx(
        'mx-auto px-6 pt-8 pb-24 max-sm:px-4 max-sm:pt-6 max-sm:pb-18',
        narrow ? 'max-w-[808px]' : 'max-w-[1120px]',
        className,
      )}
      {...props}
    />
  )
}

/** A page's heading row: title and lede on the left, actions on the right. */
export function PageHead({ title, lede, children }: { title: ReactNode; lede?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0 flex-[1_1_320px]">
        <h1 className="text-3xl leading-tight font-bold tracking-tight">{title}</h1>
        {lede && <p className="mt-1 max-w-[60ch] text-muted">{lede}</p>}
      </div>
      {children}
    </div>
  )
}

/** "← Dashboards" above a page's title. */
export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="mb-3 inline-flex items-center gap-1.5 py-0.5 text-sm font-semibold text-muted hover:text-text"
    >
      <Icon name="arrowLeft" size={14} />
      {children}
    </Link>
  )
}

/** A white panel. Stack several with `space-y-4` on their parent. */
export function Card({ className, ...props }: ComponentProps<'section'>) {
  return (
    <section
      className={cx('rounded-md border border-border bg-surface p-6 shadow-sm max-sm:p-4', className)}
      {...props}
    />
  )
}

/** A card's heading: an optional step number, a title, a line under it, and an action on the right. */
export function CardHead({
  step,
  title,
  sub,
  children,
}: {
  step?: number
  title: ReactNode
  sub?: ReactNode
  children?: ReactNode
}) {
  return (
    <div className="mb-6 flex items-start justify-between gap-4">
      <div className="flex items-start gap-3">
        {step != null && (
          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-sunken text-xs font-bold text-soft">
            {step}
          </span>
        )}
        <div>
          <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
          {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
        </div>
      </div>
      {children}
    </div>
  )
}

/** A dashed box for "nothing here yet", with what to do about it. */
export function EmptyState({
  icon,
  title,
  compact,
  children,
}: {
  icon?: IconName
  title: ReactNode
  compact?: boolean
  children?: ReactNode
}) {
  return (
    <div
      className={cx(
        'flex flex-col items-center gap-2 rounded-md border-[1.5px] border-dashed border-border-strong bg-surface text-center text-muted',
        compact ? 'p-6' : 'px-6 py-12',
      )}
    >
      {icon && (
        <span className="mb-2 grid size-11 place-items-center rounded-md bg-sunken text-soft">
          <Icon name={icon} size={20} />
        </span>
      )}
      <strong className="text-md text-text">{title}</strong>
      {children}
    </div>
  )
}

const BANNER_TONES = {
  info: 'border-border bg-surface text-soft',
  warn: 'border-amber/30 bg-amber-bg text-amber',
  error: 'border-red/25 bg-red-bg text-red',
}

/** A message across the page: something to know (info), to watch (warn) or that failed (error). */
export function Banner({
  tone = 'info',
  icon,
  children,
  action,
}: {
  tone?: keyof typeof BANNER_TONES
  icon?: IconName
  children: ReactNode
  action?: ReactNode
}) {
  return (
    <div
      className={cx('mb-4 flex items-center gap-3 rounded-md border px-4 py-3 text-sm', BANNER_TONES[tone])}
      role={tone === 'error' ? 'alert' : 'status'}
    >
      {icon && (
        <span className="shrink-0">
          <Icon name={icon} />
        </span>
      )}
      <div className="min-w-0 flex-1">{children}</div>
      {action}
    </div>
  )
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      className={cx(
        'inline-block size-3.5 shrink-0 animate-spin rounded-full border-2 border-border-strong border-t-accent',
        className,
      )}
      aria-hidden="true"
    />
  )
}

// ---------- Badges ----------

/** A small grey pill of text. */
export function Chip({ className, ...props }: ComponentProps<'span'>) {
  return (
    <span
      className={cx(
        'inline-flex h-6 items-center gap-1.5 rounded-full bg-sunken px-2.5 text-xs font-semibold whitespace-nowrap text-soft',
        className,
      )}
      {...props}
    />
  )
}

export const RAG_LABEL: Record<Rag, string> = {
  green: 'On track',
  amber: 'At risk',
  red: 'Behind plan',
}
const RAG_TONES: Record<Rag, string> = {
  green: 'bg-green-bg text-green',
  amber: 'bg-amber-bg text-amber',
  red: 'bg-red-bg text-red',
}

export function RagBadge({ rag, size }: { rag: Rag | null; size?: 'lg' }) {
  return (
    <span
      className={cx(
        'inline-flex shrink-0 items-center rounded-full font-semibold whitespace-nowrap before:rounded-full before:bg-current',
        size === 'lg' ? 'h-8 gap-2 px-3.5 text-base before:size-[9px]' : 'h-6 gap-1.5 px-2.5 text-xs before:size-[7px]',
        rag ? RAG_TONES[rag] : 'bg-sunken text-muted',
      )}
    >
      {rag ? RAG_LABEL[rag] : 'No data yet'}
    </span>
  )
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

const AVATAR_SIZES = {
  sm: 'size-[22px] text-[9px]',
  md: 'size-7 text-2xs tracking-wide',
  lg: 'size-9 text-sm tracking-wide',
}

export function Avatar({
  name,
  color,
  size = 'md',
  className,
}: {
  name: string
  color: string
  size?: 'sm' | 'md' | 'lg'
  className?: string
}) {
  return (
    <span
      className={cx(
        'inline-grid shrink-0 place-items-center rounded-full font-bold text-white select-none',
        AVATAR_SIZES[size],
        className,
      )}
      style={{ background: color }}
      title={name || 'Unnamed'}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  )
}

export function AvatarStack({ people, max = 5 }: { people: { name: string; color: string }[]; max?: number }) {
  const shown = people.slice(0, max)
  const extra = people.length - shown.length
  return (
    <span
      className="inline-flex -space-x-[3px]"
      role="img"
      aria-label={`${people.length} ${people.length === 1 ? 'person' : 'people'}`}
    >
      {shown.map((p, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: two people can share a name and a colour
        <Avatar key={i} name={p.name} color={p.color} size="sm" className="ring-2 ring-surface" />
      ))}
      {extra > 0 && (
        <span className="inline-grid size-[22px] shrink-0 place-items-center rounded-full bg-sunken text-[9px] font-bold text-soft ring-2 ring-surface">
          +{extra}
        </span>
      )}
    </span>
  )
}

const BAR_FILLS: Record<Rag, string> = { green: 'bg-green-fill', amber: 'bg-amber-fill', red: 'bg-red-fill' }

/** Shipped vs expected: solid fill = shipped, tint = in flight, tick = where capacity says we should be. */
export function ProgressBar({
  actualPct,
  expectedPct,
  inFlightPct,
  rag,
  size,
  className,
}: {
  actualPct: number
  expectedPct: number
  inFlightPct?: number
  rag: Rag
  size?: 'lg'
  className?: string
}) {
  const clamp = (n: number) => Math.max(0, Math.min(100, n))
  const part = 'absolute inset-y-0 left-0 rounded-full transition-[width] duration-200'
  return (
    <div
      className={cx('relative rounded-full bg-sunken', size === 'lg' ? 'h-3' : 'h-2', className)}
      role="img"
      aria-label={`${Math.round(actualPct)}% shipped, ${Math.round(expectedPct)}% expected by now`}
    >
      {inFlightPct != null && (
        <div className={cx(part, BAR_FILLS[rag], 'opacity-25')} style={{ width: `${clamp(inFlightPct)}%` }} />
      )}
      <div className={cx(part, BAR_FILLS[rag])} style={{ width: `${clamp(actualPct)}%` }} />
      <div
        className="absolute -inset-y-1 -ml-px w-0.5 rounded-xs bg-text ring-2 ring-surface transition-[left] duration-200"
        style={{ left: `${clamp(expectedPct)}%` }}
      />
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

// ---------- Form controls ----------

/** The look of a text field, for anything that should match one. */
export const inputClass = cx(
  'block h-10 w-full rounded-sm border border-border-strong bg-surface px-3 text-base text-text shadow-[inset_0_1px_1px_rgba(28,25,23,0.03)]',
  'transition-[border-color,box-shadow] duration-150 placeholder:text-faint hover:border-faint',
  'focus:border-accent focus:shadow-ring focus:outline-none',
  'disabled:cursor-not-allowed disabled:border-border disabled:bg-sunken disabled:text-faint',
  'aria-invalid:border-red',
)

/** A text field. `lg` for a page's main field (a dashboard's name); `mono` for code-like values. */
export function Input({ lg, mono, className, ...props }: ComponentProps<'input'> & { lg?: boolean; mono?: boolean }) {
  return (
    <input
      className={cx(
        inputClass,
        lg && 'h-12 px-4 text-lg font-semibold tracking-tight',
        mono && 'font-mono text-sm',
        className,
      )}
      {...props}
    />
  )
}

export function Textarea({ mono, className, ...props }: ComponentProps<'textarea'> & { mono?: boolean }) {
  return (
    <textarea
      className={cx(inputClass, 'h-auto resize-y py-3 leading-normal', mono && 'font-mono text-sm', className)}
      {...props}
    />
  )
}

/** The label above a control. `optional` adds a quiet "optional" after it. */
export function FieldLabel({
  optional,
  className,
  children,
  ...props
}: ComponentProps<'span'> & { optional?: boolean }) {
  return (
    <span className={cx('mb-2 flex items-baseline gap-2 text-sm font-semibold text-text', className)} {...props}>
      {children}
      {optional && <span className="font-medium text-muted">optional</span>}
    </span>
  )
}

/** The small print under a control. */
export function Helper({ error, className, ...props }: ComponentProps<'p'> & { error?: boolean }) {
  return <p className={cx('mt-2 text-xs', error ? 'text-red' : 'text-muted', className)} {...props} />
}

/** A labelled control: the label, the control (children), and help or an error under it. Rendered as a
 *  <label>, so a click on the label focuses the control; pass `as="div"` when the control is a group. */
export function Field({
  label,
  labelId,
  optional,
  helper,
  error,
  as: As = 'label',
  className,
  children,
}: {
  label: ReactNode
  /** id for the label text, when a control points at it with aria-labelledby. */
  labelId?: string
  optional?: boolean
  helper?: ReactNode
  error?: ReactNode
  as?: 'label' | 'div'
  className?: string
  children: ReactNode
}) {
  return (
    <As className={cx('block min-w-0', className)}>
      <FieldLabel id={labelId} optional={optional}>
        {label}
      </FieldLabel>
      {children}
      {error ? <Helper error>{error}</Helper> : helper ? <Helper>{helper}</Helper> : null}
    </As>
  )
}

/** A checkbox with its label beside it. */
export function CheckRow({ className, children, ...props }: ComponentProps<'input'>) {
  return (
    <label className={cx('flex cursor-pointer items-start gap-3 text-sm', className)}>
      <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-accent" {...props} />
      <span>{children}</span>
    </label>
  )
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
  return (
    <ToggleGroup
      multiple
      value={value.map(String)}
      onValueChange={(next) => onChange(next.map(Number).sort())}
      className="inline-flex flex-wrap gap-1"
      aria-label="Working days of the week"
    >
      {DOW_ORDER.map((dow) => (
        <Toggle
          key={dow}
          value={String(dow)}
          aria-label={DOW_LONG[dow]}
          title={DOW_LONG[dow]}
          className={cx(
            'rounded-sm border border-border-strong bg-surface font-semibold text-muted transition-colors duration-100 select-none',
            'hover:border-faint hover:text-text active:scale-95 data-pressed:border-text data-pressed:bg-text data-pressed:text-white',
            size === 'sm' ? 'size-[30px] text-2xs' : 'h-9 min-w-[46px] px-2 text-xs',
          )}
        >
          {size === 'sm' ? DOW_SHORT[dow][0] : DOW_SHORT[dow]}
        </Toggle>
      ))}
    </ToggleGroup>
  )
}

/** Read-only Mon→Sun dots summarising a weekly schedule. */
export function WeekDots({ value }: { value: number[] }) {
  return (
    <span className="inline-flex gap-[3px]" aria-hidden="true">
      {DOW_ORDER.map((dow) => (
        <i key={dow} className={cx('size-[7px] rounded-full', value.includes(dow) ? 'bg-soft' : 'bg-border')} />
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
  const date = cx(
    'h-full min-w-0 border-0 bg-transparent text-text outline-none',
    size === 'sm' ? 'w-32 px-2 text-sm' : 'w-[148px] px-3 text-base',
  )
  return (
    <span
      className={cx(
        'inline-flex max-w-full items-center rounded-sm border border-border-strong bg-surface shadow-[inset_0_1px_1px_rgba(28,25,23,0.03)]',
        'transition-[border-color,box-shadow] duration-150 hover:border-faint focus-within:border-accent focus-within:shadow-ring',
        size === 'sm' ? 'h-[34px]' : 'h-10',
      )}
    >
      <input
        type="date"
        className={date}
        value={start}
        aria-label={startLabel}
        onChange={(e) => {
          const v = e.target.value
          if (!v) return
          onChange({ start: v, end: end < v ? v : end })
        }}
      />
      {startExtra}
      <span className="grid place-items-center px-0.5 text-faint">
        <Icon name="arrowRight" size={14} />
      </span>
      <input
        type="date"
        className={date}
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
  size = 'md',
  className,
}: {
  value: T
  options: { value: T; label: string; title?: string }[]
  onChange: (next: T) => void
  label: string
  /** `sm` for a toolbar; `mini` to sit inside another control (AM/PM in a date field). */
  size?: 'md' | 'sm' | 'mini'
  className?: string
}) {
  return (
    <ToggleGroup
      value={[value]}
      // Clicking the option that's on would clear it: one is always on.
      onValueChange={(next) => {
        const picked = next[0] as T | undefined
        if (picked && picked !== value) onChange(picked)
      }}
      aria-label={label}
      className={cx(
        'inline-flex shrink-0 gap-0.5 bg-sunken p-0.5',
        size === 'mini' ? 'mr-1 rounded-[6px]' : 'rounded-sm border border-border',
        className,
      )}
    >
      {options.map((o) => (
        <Toggle
          key={o.value}
          value={o.value}
          title={o.title}
          className={cx(
            'border-0 bg-transparent font-semibold whitespace-nowrap text-muted transition-colors duration-100 hover:text-text',
            'data-pressed:bg-surface data-pressed:text-text data-pressed:shadow-[0_1px_2px_rgba(28,25,23,0.05),0_0_0_1px_var(--color-border)]',
            size === 'mini' ? 'h-6 rounded-xs px-[7px] text-2xs tracking-wide' : 'rounded-[6px] px-2.5 text-xs',
            size === 'md' && 'h-7',
            size === 'sm' && 'h-[26px]',
          )}
        >
          {o.label}
        </Toggle>
      ))}
    </ToggleGroup>
  )
}

/** "Saved" indicator for autosaving pages — always present, flashes green on save. */
export function SaveState({ flash }: { flash: boolean }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 text-sm transition-colors duration-300',
        flash ? 'text-green' : 'text-muted',
      )}
      role="status"
    >
      <Icon name="check" size={14} />
      {flash ? 'Saved' : 'Changes save automatically'}
    </span>
  )
}

// ---------- Overlays ----------

/** A dialog over the page, with a title bar and a close button. Escape and a click outside close it. */
export function Modal({
  open,
  onOpenChange,
  title,
  description,
  size = 'lg',
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: ReactNode
  description?: ReactNode
  size?: 'sm' | 'lg'
  children: ReactNode
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-text/40 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup
          className={cx(
            'fixed top-1/2 left-1/2 z-40 flex max-h-[min(80vh,720px)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden',
            'rounded-lg border border-border-strong bg-surface text-text shadow-lg',
            'transition-[scale,opacity] duration-150 data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:scale-[0.98] data-starting-style:opacity-0',
            size === 'sm' ? 'w-[min(440px,calc(100vw-32px))]' : 'w-[min(760px,calc(100vw-32px))]',
          )}
        >
          <div className="flex items-start justify-between gap-4 border-b border-border px-6 pt-6 pb-4">
            <div>
              <Dialog.Title className="text-xl font-semibold tracking-tight">{title}</Dialog.Title>
              {description && (
                <Dialog.Description className="mt-1 text-sm text-muted">{description}</Dialog.Description>
              )}
            </div>
            <Dialog.Close render={<IconButton aria-label="Close" />}>
              <Icon name="x" />
            </Dialog.Close>
          </div>
          <div className="overflow-auto px-6 pt-4 pb-6 text-sm">{children}</div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

/** A row that opens to show more under it (a person, someone's involvement). The whole head is the button. */
export function Disclosure({
  open,
  onOpenChange,
  lead,
  title,
  sub,
  flat,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Before the title: an avatar, say. */
  lead?: ReactNode
  title: ReactNode
  /** A quiet line under the title. */
  sub?: ReactNode
  /** No shadow, for a row inside a card. */
  flat?: boolean
  children: ReactNode
}) {
  return (
    <Collapsible.Root
      open={open}
      onOpenChange={onOpenChange}
      className={cx(
        'rounded-md border bg-surface transition-[border-color,box-shadow] duration-150',
        open ? 'border-border-strong' : 'border-border',
        !flat && (open ? 'shadow-md' : 'shadow-sm'),
      )}
    >
      <Collapsible.Trigger className="group flex w-full items-center gap-3 rounded-md border-0 bg-transparent px-5 py-3.5 text-left">
        {lead}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-semibold">{title}</span>
          {sub && <span className="mt-px flex flex-wrap items-center gap-2 text-xs text-muted">{sub}</span>}
        </span>
        <span className="shrink-0 text-faint transition-[rotate,color] duration-200 group-hover:text-text group-data-panel-open:rotate-180">
          <Icon name="chevronDown" />
        </span>
      </Collapsible.Trigger>
      <Collapsible.Panel className="border-t border-border p-6 max-sm:p-4">{children}</Collapsible.Panel>
    </Collapsible.Root>
  )
}

const LINE_COLORS = ['#1c1917', '#78716c', ...PERSON_COLORS]
const SWATCH =
  'size-[30px] shrink-0 rounded-full border-2 border-surface p-0 transition-transform duration-100 hover:scale-110'

/** A colour swatch that opens a small palette. */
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
  useEffect(() => setHex(value), [value])

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        className={cx(SWATCH, 'shadow-[0_0_0_1px_var(--color-border-strong)]')}
        style={{ background: value }}
        aria-label={`${label}: ${value}`}
        title={label}
      />
      <Popover.Portal>
        <Popover.Positioner align="start" sideOffset={6} className="z-30">
          <Popover.Popup
            aria-label={label}
            className="flex w-[196px] flex-col gap-3 rounded-md border border-border-strong bg-surface p-3 shadow-lg outline-none"
          >
            <div className="flex flex-wrap items-center gap-2">
              {LINE_COLORS.map((c) => {
                const on = c.toLowerCase() === value.toLowerCase()
                return (
                  <button
                    key={c}
                    type="button"
                    className={cx(
                      SWATCH,
                      on ? 'shadow-[0_0_0_2px_var(--color-text)]' : 'shadow-[0_0_0_1px_var(--color-border-strong)]',
                    )}
                    style={{ background: c }}
                    aria-label={c}
                    aria-pressed={on}
                    onClick={() => {
                      onChange(c)
                      setOpen(false)
                    }}
                  />
                )
              })}
              <label
                className={cx(
                  SWATCH,
                  'relative grid cursor-pointer place-items-center overflow-hidden shadow-[0_0_0_1px_var(--color-border-strong)]',
                  'bg-[conic-gradient(#e34948,#eda100,#1baf7a,#2a78d6,#6250d6,#e34948)] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent',
                )}
                title="Pick any colour"
              >
                <input
                  type="color"
                  className="absolute -inset-2 size-[200%] cursor-pointer opacity-0"
                  aria-label="Pick any colour"
                  value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#000000'}
                  onChange={(e) => onChange(e.target.value)}
                />
              </label>
            </div>
            <Input
              mono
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
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
