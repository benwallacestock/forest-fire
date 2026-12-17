/** Workflow state types Linear exposes via `state.type`. */
export type LinearStateType =
  | "triage"
  | "backlog"
  | "unstarted"
  | "started"
  | "completed"
  | "canceled";

export interface LinearState {
  id: string;
  name: string;
  type: LinearStateType;
  /** Hex colour Linear uses for this state in their UI (e.g. "#f2c94c"). */
  color?: string;
}

export interface LinearHistoryEvent {
  createdAt: string; // ISO datetime
  fromState: LinearState | null;
  toState: LinearState | null;
}

export interface LinearIssue {
  id: string;
  identifier: string; // e.g. "SPR-5143"
  title: string;
  /** Markdown body, trimmed to DESCRIPTION_LIMIT. Missing on issues cached before it was fetched. */
  description?: string | null;
  url: string;
  estimate: number | null;
  priority: number | null;
  priorityLabel: string | null;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  archivedAt: string | null;
  canceledAt: string | null;
  state: LinearState;
  parent: { identifier: string } | null;
  // Used by scope-line filters. All missing on issues cached before they were fetched.
  labels?: { nodes: { name: string }[] };
  assignee?: { name: string; displayName?: string | null } | null;
  project?: { name: string } | null;
  projectMilestone?: { name: string } | null;
  cycle?: { name: string | null; number: number } | null;
  history: LinearHistoryEvent[];
}

/** The display-bucket a state name maps to in the burnup. */
export type StateBucket =
  | "done"
  | "staging"
  | "review"
  | "dev"
  | "blocked"
  | "todo";

export interface BucketMapping {
  /** Map a state NAME → bucket. Anything unmapped falls back by state TYPE. */
  byName: Record<string, StateBucket>;
}

/** Default mapping for teams using Linear's common state names. */
export const DEFAULT_BUCKET_MAPPING: BucketMapping = {
  byName: {
    "Done": "done",
    "In Staging": "staging",
    "In review": "review",
    "Product review": "review",
    "In progress": "dev",
    "Blocked": "blocked",
  },
};
