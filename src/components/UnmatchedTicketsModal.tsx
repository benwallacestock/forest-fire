import type { LinearIssue } from '../lib/linear/types'
import { fmtNum, Modal } from './ui'

interface Props {
  /** Tickets the estimate pattern found no number in. */
  issues: LinearIssue[]
  /** All tickets the pattern was tried on. */
  total: number
  /** Whether unmatched tickets fall back to Linear's estimate. */
  fallbackToLinear?: boolean
  /** Whether it is showing. Left out, it shows for as long as it is rendered. */
  open?: boolean
  onClose: () => void
}

const TH = 'sticky top-0 border-b border-border bg-surface px-2 py-1 text-xs font-semibold text-muted'
const TD = 'border-b border-border px-2 py-1.5'

/** Every ticket the estimate pattern missed, so they can be fixed in Linear. */
export function UnmatchedTicketsModal({ issues, total, fallbackToLinear, open = true, onClose }: Props) {
  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      title={
        issues.length === 0 ? 'Every ticket matches' : `${issues.length} of ${total} tickets don't match the pattern`
      }
      description={
        issues.length === 0
          ? 'The pattern found an estimate in all of them.'
          : fallbackToLinear
            ? "No estimate was found in their title or description, so they use Linear's estimate instead."
            : 'No estimate was found in their title or description, so they count as unestimated.'
      }
    >
      {issues.length > 0 && (
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className={`${TH} text-left`}>Ticket</th>
              <th className={`${TH} text-left`}>Status</th>
              <th className={`${TH} text-right whitespace-nowrap`}>Linear estimate</th>
            </tr>
          </thead>
          <tbody>
            {issues.map((iss) => (
              <tr key={iss.id}>
                <td className={`${TD} w-full max-w-0 truncate`}>
                  {iss.url ? (
                    <a href={iss.url} target="_blank" rel="noreferrer" className="link tabular-nums">
                      {iss.identifier}
                    </a>
                  ) : (
                    <span className="text-muted tabular-nums">{iss.identifier}</span>
                  )}{' '}
                  {iss.title}
                </td>
                <td className={`${TD} whitespace-nowrap text-muted`}>{iss.state?.name ?? '–'}</td>
                <td className={`${TD} text-right whitespace-nowrap text-muted tabular-nums`}>
                  {iss.estimate != null ? fmtNum(iss.estimate) : '–'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Modal>
  )
}
