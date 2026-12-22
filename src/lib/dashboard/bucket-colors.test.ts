import { describe, expect, it } from 'vitest'
import type { StateBucket } from '../linear/types'
import { computeBucketColors } from './chart-data'

const bucketing = (name: string | undefined): StateBucket =>
  name === 'Done' ? 'done' : name === 'In Staging' ? 'staging' : name === 'In review' ? 'review' : 'todo'

const DONE = { name: 'Done', type: 'completed', color: '#111111' }
const STAGING = { name: 'In Staging', type: 'started', color: '#222222' }
const REVIEW = { name: 'In review', type: 'started', color: '#333333' }

describe('computeBucketColors', () => {
  it("takes a band's colour from the state its tickets are in", () => {
    expect(computeBucketColors([{ state: STAGING, history: [] }], bucketing).staging).toBe('#222222')
  })

  it('keeps the colour of a state every ticket has since left', () => {
    const issues = [
      {
        state: DONE,
        history: [
          { fromState: REVIEW, toState: STAGING },
          { fromState: STAGING, toState: DONE },
        ],
      },
    ]
    const colors = computeBucketColors(issues, bucketing)
    expect(colors.staging).toBe('#222222')
    expect(colors.review).toBe('#333333')
    expect(colors.done).toBe('#111111')
  })

  it('falls back to the default when no ticket was ever in the state', () => {
    expect(computeBucketColors([{ state: DONE, history: [] }], bucketing).staging).toBe('#95dba0')
  })
})
