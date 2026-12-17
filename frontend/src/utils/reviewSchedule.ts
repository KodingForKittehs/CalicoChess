import type { PositionReview } from './appState'

export interface ReviewAttempt {
  id: string
  succeeded: boolean
  reviewedAt: string
}

export interface PositionReviewHistory {
  baseline: PositionReview | null
  attempts: ReviewAttempt[]
}

const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000
const INITIAL_EASE_FACTOR = 2.5
const MINIMUM_EASE_FACTOR = 1.3

export function gradePositionReview(
  previous: PositionReview | undefined,
  succeeded: boolean,
  now: Date = new Date()
): PositionReview {
  const repetitions = succeeded ? (previous?.repetitions || 0) + 1 : 0
  const easeFactor = succeeded
    ? previous?.easeFactor || INITIAL_EASE_FACTOR
    : Math.max(MINIMUM_EASE_FACTOR, (previous?.easeFactor || INITIAL_EASE_FACTOR) - 0.2)
  const intervalDays = succeeded
    ? repetitions === 1
      ? 1
      : repetitions === 2
        ? 6
        : Math.max(1, Math.round((previous?.intervalDays || 1) * easeFactor))
    : 1

  return {
    repetitions,
    intervalDays,
    easeFactor,
    dueAt: new Date(now.getTime() + intervalDays * DAY_IN_MILLISECONDS).toISOString(),
    attempts: (previous?.attempts || 0) + 1,
    successes: (previous?.successes || 0) + Number(succeeded),
    failures: (previous?.failures || 0) + Number(!succeeded),
    lastReviewedAt: now.toISOString()
  }
}

export function replayPositionReviewHistory(
  history: PositionReviewHistory
): PositionReview | undefined {
  return [...history.attempts]
    .sort((left, right) =>
      left.reviewedAt.localeCompare(right.reviewedAt) || left.id.localeCompare(right.id)
    )
    .reduce<PositionReview | undefined>(
      (review, attempt) => gradePositionReview(
        review,
        attempt.succeeded,
        new Date(attempt.reviewedAt)
      ),
      history.baseline || undefined
    )
}
