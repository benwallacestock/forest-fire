import type { ISODate } from "../date/working-days";
import {
  DEFAULT_BUCKET_MAPPING,
  type BucketMapping,
  type LinearIssue,
  type LinearState,
  type StateBucket,
} from "./types";

/**
 * Determine what state an issue was in at end-of-day for `date`.
 *
 * - If the issue was created after `date`, returns `null` (not yet in scope).
 * - If the issue was cancelled/archived on or before `date`, returns a synthetic
 *   "Cancelled" state (callers can exclude these from scope).
 * - Otherwise, walks the history events: the state at `date` is the `toState` of
 *   the last event with `createdAt <= EOD(date)`, or the `fromState` of the first
 *   event (the initial state at creation) if no events have happened yet.
 * - If the issue has no history at all (rare), falls back to its CURRENT state.
 */
export function stateAtEod(
  issue: LinearIssue,
  date: ISODate,
): LinearState | null {
  const eod = new Date(date + "T23:59:59");
  const createdAt = new Date(issue.createdAt);
  if (createdAt > eod) return null;

  if (issue.canceledAt && new Date(issue.canceledAt) <= eod) {
    return { id: "canceled", name: "Cancelled", type: "canceled" };
  }
  if (issue.archivedAt && new Date(issue.archivedAt) <= eod) return null;

  const events = [...issue.history]
    .filter((e) => e.toState != null)
    .map((e) => ({ ...e, ts: new Date(e.createdAt) }))
    .sort((a, b) => a.ts.getTime() - b.ts.getTime());

  let current: LinearState | null =
    events.length > 0 ? events[0].fromState : issue.state;
  for (const ev of events) {
    if (ev.ts > eod) break;
    current = ev.toState;
  }
  return current ?? issue.state;
}

/** Map a Linear state → display bucket via configurable name mapping, with
 *  a fallback by state TYPE for unknown names. */
export function bucketOf(
  state: LinearState | null | undefined,
  mapping: BucketMapping = DEFAULT_BUCKET_MAPPING,
): StateBucket {
  if (!state) return "todo";
  const byName = mapping.byName[state.name];
  if (byName) return byName;
  // Fallback by type
  switch (state.type) {
    case "completed":
      return "done";
    case "started":
      return "dev"; // generic in-progress when name is unknown
    default:
      return "todo";
  }
}

/** Convenience: bucket of an issue at a given EOD. */
export function bucketAtEod(
  issue: LinearIssue,
  date: ISODate,
  mapping?: BucketMapping,
): StateBucket | null {
  const st = stateAtEod(issue, date);
  if (!st) return null;
  return bucketOf(st, mapping);
}
