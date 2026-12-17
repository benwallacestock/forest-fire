import { describe, expect, it } from 'vitest'
import type { LinearIssue } from '../linear/types'
import {
  fieldOptions,
  issuesThrough,
  lineTargetDate,
  mainConfig,
  matchesLine,
  resolveScopeLines,
  scopeLineLabel,
  targetIssues,
} from './scope-lines'

const issue = (over: Partial<LinearIssue>): LinearIssue => ({
  id: 'i',
  identifier: 'SPR-1',
  title: 'A ticket',
  url: '',
  estimate: 3,
  priority: 2,
  priorityLabel: 'High',
  createdAt: '2026-05-01T00:00:00Z',
  startedAt: null,
  completedAt: null,
  archivedAt: null,
  canceledAt: null,
  state: { id: 's', name: 'Todo', type: 'unstarted' },
  parent: null,
  history: [],
  labels: { nodes: [{ name: 'Bug' }] },
  assignee: { name: 'Ben', displayName: 'ben' },
  project: null,
  projectMilestone: null,
  cycle: null,
  ...over,
})

describe('matchesLine', () => {
  it("matches any of a filter's values", () => {
    const line = { id: 'l', filters: [{ field: 'priority' as const, values: ['Urgent', 'High'] }] }
    expect(matchesLine(issue({ priority: 2 }), line)).toBe(true)
    expect(matchesLine(issue({ priority: 3 }), line)).toBe(false)
    expect(matchesLine(issue({ priority: null }), line)).toBe(false)
  })
  it('needs every filter to pass, and supports exclusion', () => {
    const line = {
      id: 'l',
      filters: [
        { field: 'priority' as const, values: ['High'] },
        { field: 'label' as const, values: ['Bug'], exclude: true },
      ],
    }
    expect(matchesLine(issue({}), line)).toBe(false)
    expect(matchesLine(issue({ labels: { nodes: [{ name: 'Feature' }] } }), line)).toBe(true)
  })
  it('can pick tickets with nothing in a field', () => {
    const line = { id: 'l', filters: [{ field: 'assignee' as const, values: ['Unassigned'] }] }
    expect(matchesLine(issue({ assignee: null }), line)).toBe(true)
    expect(matchesLine(issue({}), line)).toBe(false)
  })
  it('ignores filters with nothing picked', () => {
    expect(matchesLine(issue({}), { id: 'l', filters: [{ field: 'label', values: [] }] })).toBe(true)
  })
  it('still reads lines saved as a list of priorities', () => {
    expect(matchesLine(issue({ priority: 1 }), { id: 'l', priorities: [1, 2] })).toBe(true)
    expect(matchesLine(issue({ priority: 4 }), { id: 'l', priorities: [1, 2] })).toBe(false)
  })
})

describe('labels and options', () => {
  it('names a line after its filters unless it has its own name', () => {
    const filters = [
      { field: 'priority' as const, values: ['Urgent', 'High'] },
      { field: 'label' as const, values: ['Bug'], exclude: true },
    ]
    expect(scopeLineLabel({ id: 'l', filters })).toBe('Urgent + High · not Bug')
    expect(scopeLineLabel({ id: 'l', label: 'Must ship', filters })).toBe('Must ship')
  })
  it('lists the values seen on the tickets, empties last', () => {
    const issues = [issue({}), issue({ assignee: null }), issue({ assignee: { name: 'Aisha', displayName: 'aisha' } })]
    expect(fieldOptions(issues, 'assignee')).toEqual(['aisha', 'ben', 'Unassigned'])
  })
})

describe('target line', () => {
  const must = { id: 'm', filters: [{ field: 'priority' as const, values: ['Urgent'] }] }
  it('defaults to a total-scope target', () => {
    const lines = resolveScopeLines({})
    expect(lines).toHaveLength(1)
    expect(lines[0].target).toBe(true)
    expect(targetIssues({}, [issue({}), issue({ priority: 1 })])).toHaveLength(2)
  })
  it('keeps total scope as the target for lines saved before targets existed', () => {
    const lines = resolveScopeLines({ scopeLines: [must] })
    expect(lines.map((l) => !!l.target)).toEqual([true, false])
    expect(lines[0].label).toBe('Total scope')
  })
  it("measures only the target line's tickets", () => {
    const cfg = {
      scopeLines: [
        { ...must, target: true },
        { id: 'all', filters: [] },
      ],
    }
    expect(resolveScopeLines(cfg)).toHaveLength(2)
    expect(targetIssues(cfg, [issue({}), issue({ priority: 1 })])).toHaveLength(1)
  })
})

describe('goals in order', () => {
  const config = {
    startDate: '2026-11-16',
    targetDate: '2026-12-18',
    scopeLines: [
      { id: 'beta', filters: [{ field: 'label' as const, values: ['Bug'] }], target: true, targetDate: '2026-12-04' },
      { id: 'min', filters: [{ field: 'priority' as const, values: ['Urgent'] }] },
    ],
  }
  const bug = issue({ id: 'a' })
  const urgent = issue({ id: 'b', priority: 1, labels: { nodes: [] } })
  const other = issue({ id: 'c', priority: 3, labels: { nodes: [] } })

  it('makes the last goal the target, with its date', () => {
    const c = mainConfig(config)
    expect(c.targetDate).toBe('2026-12-18')
    expect(c.scopeLines?.map((l) => !!l.target)).toEqual([false, true])
    expect(resolveScopeLines(mainConfig({ ...config, scopeLines: undefined }))[0].id).toBe('total')
  })

  it('uses the dashboard date for a goal with none, or one before the start', () => {
    expect(lineTargetDate(config, config.scopeLines[0])).toBe('2026-12-04')
    expect(lineTargetDate(config, config.scopeLines[1])).toBe('2026-12-18')
    expect(lineTargetDate(config, { id: 'x', targetDate: '2026-11-01' })).toBe('2026-12-18')
  })

  it("counts a goal's tickets together with every goal before it", () => {
    const all = [bug, urgent, other]
    expect(issuesThrough(config.scopeLines, 0, all).map((i) => i.id)).toEqual(['a'])
    expect(issuesThrough(config.scopeLines, 1, all).map((i) => i.id)).toEqual(['a', 'b'])
    expect(targetIssues(mainConfig(config), all).map((i) => i.id)).toEqual(['a', 'b'])
    expect(issuesThrough([{ id: 't', filters: [] }, config.scopeLines[1]], 1, all)).toHaveLength(3)
  })
})
