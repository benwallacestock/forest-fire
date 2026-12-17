export const LIST_QUERY_BY_MODE = {
  milestone: `query($id: String!) { projectMilestone(id: $id) { id name targetDate issues(first: 250) { nodes { id identifier title description url estimate priority priorityLabel createdAt startedAt completedAt archivedAt canceledAt state { id name type color } parent { identifier } labels(first: 10) { nodes { name } } assignee { name displayName } project { name } projectMilestone { name } cycle { name number } } } } }`,
  project: `query($id: String!) { project(id: $id) { id name startDate targetDate issues(first: 250) { nodes { id identifier title description url estimate priority priorityLabel createdAt startedAt completedAt archivedAt canceledAt state { id name type color } parent { identifier } labels(first: 10) { nodes { name } } assignee { name displayName } project { name } projectMilestone { name } cycle { name number } } } } }`,
  cycle: `query($id: String!) { cycle(id: $id) { id name startsAt endsAt issues(first: 250) { nodes { id identifier title description url estimate priority priorityLabel createdAt startedAt completedAt archivedAt canceledAt state { id name type color } parent { identifier } labels(first: 10) { nodes { name } } assignee { name displayName } project { name } projectMilestone { name } cycle { name number } } } } }`,
} as const;

export const FILTER_QUERY = `query($filter: IssueFilter!) {
  issues(filter: $filter, first: 250) {
    nodes {
      id identifier title description url estimate priority priorityLabel
      createdAt startedAt completedAt archivedAt canceledAt
      state { id name type color }
      parent { identifier } labels(first: 10) { nodes { name } } assignee { name displayName } project { name } projectMilestone { name } cycle { name number }
    }
  }
}`;

export const HISTORY_QUERY = `query Hist($id: String!) { issue(id: $id) { history(first: 50) { nodes { createdAt fromState { id name type color } toState { id name type color } } } } }`;

export const TEAMS_QUERY = `query { teams(first: 100) { nodes { id name key } } }`;

export const TEAM_SCOPE_QUERY = `query($id: String!) {
  team(id: $id) {
    id
    projects(first: 50, orderBy: updatedAt) {
      nodes { id name startDate targetDate }
    }
    cycles(first: 20, orderBy: updatedAt) {
      nodes { id name number startsAt endsAt }
    }
    members(first: 100) {
      nodes { id name displayName email }
    }
  }
}`;

export const PROJECT_MILESTONES_QUERY = `query($id: String!) {
  project(id: $id) {
    projectMilestones(first: 50) {
      nodes { id name targetDate }
    }
  }
}`;
