import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Icon } from './ui'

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

/** A select you can type into: click or start typing to open, filter, arrow keys + Enter to pick. */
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
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const listRef = useRef<HTMLUListElement | null>(null)
  const id = useId()

  const selected = options.find((o) => o.value === value) ?? null

  const filtered = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    if (words.length === 0) return options
    return options.filter((o) => {
      const hay = `${o.label} ${o.hint ?? ''}`.toLowerCase()
      return words.every((w) => hay.includes(w))
    })
  }, [options, query])

  function openWith(initialQuery = '') {
    if (disabled) return
    setQuery(initialQuery)
    const at = initialQuery ? 0 : options.findIndex((o) => o.value === value)
    setActive(Math.max(0, at))
    setOpen(true)
  }
  function close(refocus: boolean) {
    setOpen(false)
    if (refocus) triggerRef.current?.focus()
  }
  function pick(o: ComboOption) {
    if (o.value !== value) onChange(o.value)
    close(true)
  }

  useEffect(() => {
    if (!open) return
    inputRef.current?.focus()
    function onDown(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  // Keep the highlighted row in view while arrowing through a long list.
  useEffect(() => {
    if (!open) return
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [open, active, filtered])

  function onTriggerKey(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      openWith()
    } else if (e.key.length === 1 && e.key !== ' ' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      // Start typing on the closed control to jump straight into a search.
      e.preventDefault()
      openWith(e.key)
    }
  }

  function onInputKey(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((i) => (filtered.length ? (i + 1) % filtered.length : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => (filtered.length ? (i - 1 + filtered.length) % filtered.length : 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const o = filtered[active]
      if (o) pick(o)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      close(true)
    } else if (e.key === 'Tab') {
      setOpen(false)
    }
  }

  return (
    <div className={`combo ${open ? 'open' : ''}`} ref={rootRef}>
      <button
        type="button"
        ref={triggerRef}
        className="combo-trigger"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={`${labelId} ${id}-value`}
        onClick={() => (open ? close(false) : openWith())}
        onKeyDown={onTriggerKey}
      >
        <span id={`${id}-value`} className={`combo-value ${selected ? '' : 'placeholder'}`}>
          {selected ? selected.label : placeholder}
        </span>
        {selected?.hint && <span className="combo-hint">{selected.hint}</span>}
        {loading ? (
          <span className="spinner" />
        ) : (
          <span className="combo-chev">
            <Icon name="chevronDown" />
          </span>
        )}
      </button>

      {open && (
        <div className="combo-pop">
          <div className="combo-search">
            <Icon name="search" />
            <input
              ref={inputRef}
              role="combobox"
              aria-expanded="true"
              aria-controls={`${id}-list`}
              aria-activedescendant={filtered[active] ? `${id}-opt-${active}` : undefined}
              aria-labelledby={labelId}
              aria-autocomplete="list"
              autoComplete="off"
              spellCheck={false}
              placeholder={searchPlaceholder}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setActive(0)
              }}
              onKeyDown={onInputKey}
            />
            {options.length > 0 && (
              <span className="combo-count num">
                {query ? `${filtered.length} of ${options.length}` : options.length}
              </span>
            )}
          </div>
          <ul className="combo-list" role="listbox" id={`${id}-list`} aria-labelledby={labelId} ref={listRef}>
            {filtered.map((o, i) => (
              <li
                key={o.value}
                id={`${id}-opt-${i}`}
                role="option"
                aria-selected={o.value === value}
                data-active={i === active}
                className="combo-option"
                onMouseMove={() => {
                  if (i !== active) setActive(i)
                }}
                // Keep focus in the search box so the click isn't eaten by a blur.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(o)}
              >
                <span className="combo-check">{o.value === value && <Icon name="check" size={14} />}</span>
                <span className="combo-label">{highlight(o.label, query)}</span>
                {o.hint && <span className="combo-hint">{o.hint}</span>}
              </li>
            ))}
            {filtered.length === 0 && (
              <li className="combo-empty" role="presentation">
                {options.length === 0 ? 'Nothing to choose from yet.' : <>Nothing matches “{query}”.</>}
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  )
}
