import { Combobox as BaseCombobox } from '@base-ui/react/combobox'
import { useState } from 'react'
import { cx, Icon, Spinner } from './ui'

export interface ComboOption {
  value: string
  label: string
  /** Secondary text shown on the right (a team key, a date). Also searchable. */
  hint?: string
}

interface Props {
  options: ComboOption[]
  value: string
  onChange: (value: string) => void
  /** Shown on the trigger when nothing is selected — also the place to say why it's disabled. */
  placeholder: string
  /** id of the visible label element, for screen readers. */
  labelId: string
  searchPlaceholder?: string
  disabled?: boolean
  loading?: boolean
}

/** Wraps the first match of `query` in <mark> so the eye lands on why a row matched. */
function highlight(text: string, query: string) {
  const q = query.trim().toLowerCase()
  const at = q ? text.toLowerCase().indexOf(q) : -1
  if (at < 0) return text
  return (
    <>
      {text.slice(0, at)}
      <mark>{text.slice(at, at + q.length)}</mark>
      {text.slice(at + q.length)}
    </>
  )
}

/** Every word typed has to appear somewhere in the label or the hint. */
function matches(o: ComboOption, query: string): boolean {
  const hay = `${o.label} ${o.hint ?? ''}`.toLowerCase()
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => hay.includes(w))
}

/** A select you can search: open it, type to filter, arrow keys and Enter to pick. */
export function Combobox({
  options,
  value,
  onChange,
  placeholder,
  labelId,
  searchPlaceholder = 'Search…',
  disabled,
  loading,
}: Props) {
  const [query, setQuery] = useState('')
  const selected = options.find((o) => o.value === value) ?? null
  const shown = query ? options.filter((o) => matches(o, query)).length : options.length

  return (
    <BaseCombobox.Root
      items={options}
      value={selected}
      onValueChange={(next: ComboOption | null) => {
        if (next && next.value !== value) onChange(next.value)
      }}
      inputValue={query}
      onInputValueChange={setQuery}
      onOpenChangeComplete={(open) => {
        if (!open) setQuery('')
      }}
      filter={matches}
      isItemEqualToValue={(a: ComboOption, b: ComboOption) => a.value === b.value}
      autoHighlight
      disabled={disabled}
    >
      <BaseCombobox.Trigger
        aria-labelledby={labelId}
        className={cx(
          'group flex h-10 w-full items-center gap-2 rounded-sm border border-border-strong bg-surface px-3 text-left text-base shadow-[inset_0_1px_1px_rgba(28,25,23,0.03)]',
          'transition-[border-color,box-shadow] duration-150 hover:border-faint focus-visible:border-accent focus-visible:shadow-ring focus-visible:outline-none',
          'data-popup-open:border-accent data-popup-open:shadow-ring',
          'disabled:cursor-not-allowed disabled:border-border disabled:bg-sunken disabled:shadow-none',
        )}
      >
        <span className={cx('min-w-0 flex-1 truncate', !selected && 'text-muted', disabled && 'text-faint')}>
          {selected ? selected.label : placeholder}
        </span>
        {selected?.hint && (
          <span className="shrink-0 text-xs whitespace-nowrap text-muted tabular-nums">{selected.hint}</span>
        )}
        {loading ? (
          <Spinner />
        ) : (
          <span className="inline-flex shrink-0 text-muted transition-transform duration-200 group-disabled:text-faint group-data-popup-open:rotate-180">
            <Icon name="chevronDown" />
          </span>
        )}
      </BaseCombobox.Trigger>

      <BaseCombobox.Portal>
        <BaseCombobox.Positioner align="start" sideOffset={6} className="z-50">
          <BaseCombobox.Popup
            aria-labelledby={labelId}
            className={cx(
              'w-max max-w-[min(420px,var(--available-width))] min-w-(--anchor-width) origin-(--transform-origin) overflow-hidden rounded-md border border-border-strong bg-surface shadow-lg',
              'transition-[translate,opacity] duration-100 data-ending-style:opacity-0 data-starting-style:-translate-y-1 data-starting-style:opacity-0',
            )}
          >
            <div className="flex h-11 items-center gap-2 border-b border-border px-3 text-muted">
              <Icon name="search" />
              <BaseCombobox.Input
                placeholder={searchPlaceholder}
                spellCheck={false}
                className="h-full min-w-0 flex-1 border-0 bg-transparent text-base text-text outline-none placeholder:text-faint"
              />
              {options.length > 0 && (
                <span className="shrink-0 text-xs text-faint tabular-nums">
                  {query ? `${shown} of ${options.length}` : options.length}
                </span>
              )}
            </div>
            <BaseCombobox.Empty>
              <div className="px-3 py-4 text-center text-sm text-muted">
                {options.length === 0 ? 'Nothing to choose from yet.' : <>Nothing matches “{query}”.</>}
              </div>
            </BaseCombobox.Empty>
            <BaseCombobox.List className="max-h-72 scroll-py-1 overflow-y-auto overscroll-contain p-1 empty:p-0">
              {(o: ComboOption) => (
                <BaseCombobox.Item
                  key={o.value}
                  value={o}
                  className="group flex min-h-9 cursor-pointer items-center gap-2 rounded-[6px] py-1.5 pr-3 pl-2 outline-none select-none data-highlighted:bg-sunken"
                >
                  <span className="inline-flex w-4 shrink-0 text-accent">
                    <BaseCombobox.ItemIndicator>
                      <Icon name="check" size={14} />
                    </BaseCombobox.ItemIndicator>
                  </span>
                  <span className="min-w-0 flex-1 wrap-anywhere group-data-selected:font-semibold">
                    {highlight(o.label, query)}
                  </span>
                  {o.hint && (
                    <span className="shrink-0 text-xs whitespace-nowrap text-muted tabular-nums">{o.hint}</span>
                  )}
                </BaseCombobox.Item>
              )}
            </BaseCombobox.List>
          </BaseCombobox.Popup>
        </BaseCombobox.Positioner>
      </BaseCombobox.Portal>
    </BaseCombobox.Root>
  )
}
