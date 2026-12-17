import { useEffect, useRef } from 'react'
import type { LinearIssue } from '../lib/linear/types'
import { fmtNum, Icon } from './ui'

interface Props {
  /** Tickets the estimate pattern found no number in. */
  issues: LinearIssue[]
  /** All tickets the pattern was tried on. */
  total: number
  /** Whether unmatched tickets fall back to Linear's estimate. */
  fallbackToLinear?: boolean
  onClose: () => void
}

/** Every ticket the estimate pattern missed, so they can be fixed in Linear. */
export function UnmatchedTicketsModal({ issues, total, fallbackToLinear, onClose }: Props) {
  const ref = useRef<HTMLDialogElement | null>(null)
  useEffect(() => {
    const el = ref.current
    if (el && !el.open) el.showModal()
  }, [])

  return (
    <dialog
      ref={ref}
      className="modal"
      aria-labelledby="unmatched-title"
      onClose={onClose}
      // A click on the backdrop lands on the dialog element itself.
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close()
      }}
    >
      <div className="modal-head">
        <div>
          <h2 id="unmatched-title">
            {issues.length === 0
              ? 'Every ticket matches'
              : `${issues.length} of ${total} tickets don't match the pattern`}
          </h2>
          <p>
            {issues.length === 0
              ? 'The pattern found an estimate in all of them.'
              : fallbackToLinear
                ? "No estimate was found in their title or description, so they use Linear's estimate instead."
                : 'No estimate was found in their title or description, so they count as unestimated.'}
          </p>
        </div>
        <button type="button" className="icon-btn" aria-label="Close" onClick={() => ref.current?.close()}>
          <Icon name="x" />
        </button>
      </div>
      {issues.length > 0 && (
        <div className="modal-body">
          <table className="preview-table">
            <thead>
              <tr>
                <th>Ticket</th>
                <th>Status</th>
                <th className="r">Linear estimate</th>
              </tr>
            </thead>
            <tbody>
              {issues.map((iss) => (
                <tr key={iss.id}>
                  <td>
                    {iss.url ? (
                      <a href={iss.url} target="_blank" rel="noreferrer" className="num">
                        {iss.identifier}
                      </a>
                    ) : (
                      <span className="muted num">{iss.identifier}</span>
                    )}{' '}
                    {iss.title}
                  </td>
                  <td className="muted" style={{ whiteSpace: 'nowrap' }}>
                    {iss.state?.name ?? '–'}
                  </td>
                  <td className="r num muted">{iss.estimate != null ? fmtNum(iss.estimate) : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </dialog>
  )
}
