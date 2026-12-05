import type { AppState, PositionReview } from "./appState"

const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000
const INITIAL_EASE_FACTOR = 2.5
const MINIMUM_EASE_FACTOR = 1.3

export function getDueStudyPositionIds(
  state: AppState,
  selectedTagIds: string[],
  now: Date = new Date()
): string[] {
  const studyTagIds = new Set(
    state.tags.filter(tag => tag.usedForStudies !== false).map(tag => tag.id)
  )
  const selectedTags = new Set(selectedTagIds.filter(tagId => studyTagIds.has(tagId)))
  if (selectedTags.size === 0) return []

  return Object.values(state.positions)
    .filter(position =>
      position.moves.length > 0 &&
      (state.positionTags[position.id] || []).some(tagId => selectedTags.has(tagId)) &&
      (!state.reviewSchedule[position.id] ||
        new Date(state.reviewSchedule[position.id].dueAt).getTime() <= now.getTime())
    )
    .map(position => position.id)
    .sort((leftId, rightId) => {
      const leftDueAt = state.reviewSchedule[leftId]?.dueAt || ""
      const rightDueAt = state.reviewSchedule[rightId]?.dueAt || ""
      return leftDueAt.localeCompare(rightDueAt) || leftId.localeCompare(rightId)
    })
}

export function getNextStudyDueAt(
  state: AppState,
  selectedTagIds: string[]
): string | null {
  const studyTagIds = new Set(
    state.tags.filter(tag => tag.usedForStudies !== false).map(tag => tag.id)
  )
  const selectedTags = new Set(selectedTagIds.filter(tagId => studyTagIds.has(tagId)))
  const dueDates = Object.values(state.positions)
    .filter(position =>
      position.moves.length > 0 &&
      (state.positionTags[position.id] || []).some(tagId => selectedTags.has(tagId)) &&
      state.reviewSchedule[position.id]
    )
    .map(position => state.reviewSchedule[position.id].dueAt)
    .sort()

  return dueDates[0] || null
}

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
