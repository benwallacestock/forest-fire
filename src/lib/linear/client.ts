import {
  FILTER_QUERY,
  HISTORY_QUERY,
  LIST_QUERY_BY_MODE,
  PROJECT_MILESTONES_QUERY,
  TEAMS_QUERY,
  TEAM_SCOPE_QUERY,
} from "./queries";
import type { LinearIssue } from "./types";

export class LinearAPIError extends Error {
  constructor(message: string, public status?: number) {
    super(message);
    this.name = "LinearAPIError";
  }
}

export interface LinearClientOptions {
  /** A personal API key, or an OAuth access token. */
  token: string;
  /** Which of the two `token` is: they go in the Authorization header differently. */
  kind: "apiKey" | "oauth";
  /** Called when Linear rejects the token. Resolves to a fresh one, or null if there's none to be had. */
  refresh?: () => Promise<string | null>;
}

const REJECTED = "Linear no longer accepts this connection. Connect again to load fresh data.";

/** Linear answers an expired, revoked or mistyped token with a 401, or a 400 carrying an authentication error. */
async function isAuthFailure(res: Response): Promise<boolean> {
  if (res.status === 401) return true;
  if (res.status !== 400) return false;
  const body = await res.clone().text().catch(() => "");
  return /authentication (error|required)|not authenticated/i.test(body);
}

/** The sentence Linear wrote for people, pulled out of its JSON error body. */
function readableError(body: string): string | null {
  try {
    const errors = (JSON.parse(body) as { errors?: { message?: string; extensions?: { userPresentableMessage?: string } }[] }).errors ?? [];
    const lines = errors.map((e) => e.extensions?.userPresentableMessage || e.message).filter(Boolean);
    return lines.length ? [...new Set(lines)].join(" ") : null;
  } catch {
    return null;
  }
}

/** Thin Linear GraphQL client, authenticated with a personal API key or an OAuth token. */
/** Characters of each issue description kept after fetching. */
export const DESCRIPTION_LIMIT = 4000;

export class LinearClient {
  constructor(private opts: LinearClientOptions) {}

  async gql<T = unknown>(
    query: string,
    variables: Record<string, unknown> = {},
  ): Promise<T> {
    let res = await this.post(query, variables);
    if (await isAuthFailure(res)) {
      // OAuth access tokens are short-lived: try once to swap the refresh token for a new one.
      const fresh = await this.opts.refresh?.().catch(() => null);
      if (!fresh) throw new LinearAPIError(REJECTED, 401);
      this.opts.token = fresh;
      res = await this.post(query, variables);
      if (await isAuthFailure(res)) throw new LinearAPIError(REJECTED, 401);
    }
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new LinearAPIError(readableError(body) ?? `Linear returned an error (HTTP ${res.status}).`, res.status);
    }
    const json = await res.json();
    if (json.errors) {
      throw new LinearAPIError(readableError(JSON.stringify(json)) ?? "Linear returned an error.");
    }
    return json.data as T;
  }

  private post(query: string, variables: Record<string, unknown>): Promise<Response> {
    return fetch("https://api.linear.app/graphql", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: this.opts.kind === "oauth" ? `Bearer ${this.opts.token}` : this.opts.token },
      body: JSON.stringify({ query, variables }),
    });
  }

  async listTeams() {
    const d = await this.gql<{ teams: { nodes: { id: string; name: string; key: string }[] } }>(TEAMS_QUERY);
    return d.teams.nodes;
  }

  async getTeamScope(teamId: string) {
    type T = {
      team: {
        projects: { nodes: { id: string; name: string; startDate: string | null; targetDate: string | null }[] };
        cycles: { nodes: { id: string; name: string | null; number: number; startsAt: string; endsAt: string }[] };
        members: { nodes: { id: string; name: string; displayName: string; email: string }[] };
      } | null;
    };
    const d = await this.gql<T>(TEAM_SCOPE_QUERY, { id: teamId });
    return d.team;
  }

  async listProjectMilestones(projectId: string) {
    type T = {
      project: {
        projectMilestones: { nodes: { id: string; name: string; targetDate: string | null }[] };
      } | null;
    };
    const d = await this.gql<T>(PROJECT_MILESTONES_QUERY, { id: projectId });
    return d.project?.projectMilestones.nodes ?? [];
  }

  /**
   * Fetch issues for a scope + per-issue history.
   * Pulls history only for issues that have moved (have a startedAt/completedAt/canceledAt).
   */
  async fetchScopeIssues(
    mode: "milestone" | "project" | "cycle" | "filter",
    arg: string | Record<string, unknown>,
    onProgress?: (done: number, total: number, ident: string) => void,
    /** `history: false` skips the per-issue status history: one request, enough to list and filter tickets. */
    options: { history?: boolean } = {},
  ): Promise<LinearIssue[]> {
    let issues: LinearIssue[];
    if (mode === "filter") {
      const r = await this.gql<{ issues: { nodes: Omit<LinearIssue, "history">[] } }>(
        FILTER_QUERY,
        { filter: arg as Record<string, unknown> },
      );
      issues = r.issues.nodes.map((n) => ({ ...n, history: [] }));
    } else {
      const r = await this.gql<Record<string, { issues: { nodes: Omit<LinearIssue, "history">[] } } | null>>(
        LIST_QUERY_BY_MODE[mode],
        { id: arg as string },
      );
      const container =
        mode === "milestone" ? r.projectMilestone : mode === "project" ? r.project : r.cycle;
      if (!container) throw new LinearAPIError(`No ${mode} found for that ID`);
      issues = container.issues.nodes.map((n) => ({ ...n, history: [] }));
    }

    // Descriptions are only read for estimate extraction; trim them so a big
    // project still fits in the localStorage cache.
    for (const iss of issues) {
      if (iss.description && iss.description.length > DESCRIPTION_LIMIT) {
        iss.description = iss.description.slice(0, DESCRIPTION_LIMIT);
      }
    }

    if (options.history === false) return issues;

    const needHistory = issues.filter(
      (i) => i.startedAt || i.completedAt || i.canceledAt,
    );
    for (let idx = 0; idx < needHistory.length; idx++) {
      const iss = needHistory[idx];
      onProgress?.(idx + 1, needHistory.length, iss.identifier);
      const h = await this.gql<{ issue: { history: { nodes: LinearIssue["history"] } } | null }>(
        HISTORY_QUERY,
        { id: iss.id },
      );
      iss.history = h.issue?.history.nodes ?? [];
    }
    return issues;
  }
}
