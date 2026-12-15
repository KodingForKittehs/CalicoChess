import { describe, expect, it } from 'vitest'
import { DEFAULT_STATE, type AppState } from './appState'
import {
  getAllStudyPositionIds,
  getDueStudyPositionIds,
  getNextStudyDueAt,
  getStudyMoves,
  gradePositionReview
} from './study'

describe('spaced repetition scheduling', () => {
  const now = new Date('2026-01-01T00:00:00.000Z')

  it('accepts tagged positions on either selected tag and excludes future, untagged, or empty positions', () => {
    const state: AppState = {
      ...DEFAULT_STATE,
      positions: {
        ...DEFAULT_STATE.positions,
        a: { id: 'a', fen: '', moves: [{ san: 'e4', uci: 'e2e4', targetPositionId: 'target' }] },
        a2: { id: 'a2', fen: '', moves: [{ san: 'd4', uci: 'd2d4', targetPositionId: 'target' }] },
        b: { id: 'b', fen: '', moves: [{ san: 'd4', uci: 'd2d4', targetPositionId: 'target' }] },
        c: { id: 'c', fen: '', moves: [{ san: 'Nf3', uci: 'g1f3', targetPositionId: 'target' }] },
        future: { id: 'future', fen: '', moves: [{ san: 'c4', uci: 'c2c4', targetPositionId: 'target' }] },
        untagged: { id: 'untagged', fen: '', moves: [{ san: 'b3', uci: 'b2b3', targetPositionId: 'target' }] },
        empty: { id: 'empty', fen: '', moves: [] }
      },
      tags: [
        { id: 'tag-white', name: 'White', createdAt: '', updatedAt: '' },
        { id: 'tag-french-advance', name: 'French Advance', createdAt: '', updatedAt: '', usedForStudies: true },
        { id: 'other-tag', name: 'Other', createdAt: '', updatedAt: '', usedForStudies: false }
      ],
      positionTags: {
        a: ['tag-white'],
        a2: ['tag-white'],
        b: ['tag-french-advance'],
        c: ['other-tag'],
        future: ['tag-white'],
        empty: ['tag-white']
      },
      moveTags: {
        untagged: { 'b2b3': ['tag-white'] }
      },
      reviewSchedule: {
        b: {
          repetitions: 1,
          intervalDays: 1,
          easeFactor: 2.5,
          dueAt: '2025-12-31T00:00:00.000Z',
          attempts: 1,
          successes: 1,
          failures: 0,
          lastReviewedAt: '2025-12-30T00:00:00.000Z'
        },
        future: {
          repetitions: 1,
          intervalDays: 1,
          easeFactor: 2.5,
          dueAt: '2026-01-02T00:00:00.000Z',
          attempts: 1,
          successes: 1,
          failures: 0,
          lastReviewedAt: '2026-01-01T00:00:00.000Z'
        }
      }
    }

    expect(getDueStudyPositionIds(state, ['tag-white', 'tag-french-advance'], now))
      .toEqual(['a', 'a2', 'untagged', 'b'])
    expect(getDueStudyPositionIds(state, ['other-tag'], now)).toEqual([])
    expect(getDueStudyPositionIds(state, [], now)).toEqual([])
    expect(getAllStudyPositionIds(state, ['tag-white', 'tag-french-advance']))
      .toEqual(['a', 'a2', 'untagged', 'b', 'future'])
    expect(getAllStudyPositionIds(state, ['other-tag'])).toEqual([])
    expect(getNextStudyDueAt(state, ['tag-white'])).toBe('2026-01-02T00:00:00.000Z')
    expect(getNextStudyDueAt(state, [])).toBeNull()
  })

  it('increases correct-answer intervals and resets failed reviews while tracking outcomes', () => {
    const first = gradePositionReview(undefined, true, now)
    const second = gradePositionReview(first, true, now)
    const third = gradePositionReview(second, true, now)
    const failed = gradePositionReview(third, false, now)
    const minimumEaseFailure = gradePositionReview({ ...failed, easeFactor: 1.3 }, false, now)
    const fallbackEase = gradePositionReview({ ...first, easeFactor: 0 }, true, now)

    expect([first.intervalDays, second.intervalDays, third.intervalDays]).toEqual([1, 6, 15])
    expect(failed).toMatchObject({
      repetitions: 0,
      intervalDays: 1,
      easeFactor: 2.3,
      attempts: 4,
      successes: 3,
      failures: 1
    })
    expect(minimumEaseFailure.easeFactor).toBe(1.3)
    expect(fallbackEase.easeFactor).toBe(2.5)
  })

  it('returns no study moves when a position does not exist', () => {
    expect(getStudyMoves(DEFAULT_STATE, 'missing-position', [])).toEqual([])
  })
})
