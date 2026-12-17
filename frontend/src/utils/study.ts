import { INITIAL_POSITION_ID, type AppState, type PositionMove } from "./appState"

export { gradePositionReview } from "./reviewSchedule"

export function getLastMoveToPosition(state: AppState, positionId: string): PositionMove | null {
  const findMove = (sourcePositionId: string, visited: Set<string>): PositionMove | null => {
    if (visited.has(sourcePositionId)) return null
    visited.add(sourcePositionId)

    for (const move of state.positions[sourcePositionId]?.moves || []) {
      if (!state.positions[move.targetPositionId]) continue
      if (move.targetPositionId === positionId) return move
      const nextMove = findMove(move.targetPositionId, visited)
      if (nextMove) return nextMove
    }

    return null
  }

  const moveOnRootPath = positionId === INITIAL_POSITION_ID
    ? null
    : findMove(INITIAL_POSITION_ID, new Set())
  if (moveOnRootPath) return moveOnRootPath

  return Object.values(state.positions)
    .flatMap(position => position.moves)
    .find(move => move.targetPositionId === positionId) || null
}

function getSelectedStudyTags(state: AppState, selectedTagIds: string[]): Set<string> {
  const studyTagIds = new Set(
    state.tags.filter(tag => tag.usedForStudies !== false).map(tag => tag.id)
  )
  return new Set(selectedTagIds.filter(tagId => studyTagIds.has(tagId)))
}

export function getStudyMoves(
  state: AppState,
  positionId: string,
  selectedTagIds: string[]
) {
  const position = state.positions[positionId]
  if (!position) return []

  const selectedTags = getSelectedStudyTags(state, selectedTagIds)
  const taggedMoves = position.moves.filter(move =>
    (state.moveTags[positionId]?.[move.uci] || []).some(tagId => selectedTags.has(tagId))
  )
  return taggedMoves.length > 0 ? taggedMoves : position.moves
}

export function isPositionIncludedInStudy(
  state: AppState,
  positionId: string,
  selectedTagIds: string[]
): boolean {
  return hasSelectedPositionOrMoveTag(state, positionId, getSelectedStudyTags(state, selectedTagIds))
}

function hasSelectedPositionOrMoveTag(
  state: AppState,
  positionId: string,
  selectedTags: Set<string>
): boolean {
  return (state.positionTags[positionId] || []).some(tagId => selectedTags.has(tagId)) ||
    Object.values(state.moveTags[positionId] || {}).some(tagIds =>
      tagIds.some(tagId => selectedTags.has(tagId))
    )
}

export function getDueStudyPositionIds(
  state: AppState,
  selectedTagIds: string[],
  now: Date = new Date()
): string[] {
  return getStudyPositionIds(state, selectedTagIds, now, false)
}

export function getAllStudyPositionIds(
  state: AppState,
  selectedTagIds: string[]
): string[] {
  return getStudyPositionIds(state, selectedTagIds, new Date(), true)
}

function getStudyPositionIds(
  state: AppState,
  selectedTagIds: string[],
  now: Date,
  includeFutureReviews: boolean
): string[] {
  const selectedTags = getSelectedStudyTags(state, selectedTagIds)
  if (selectedTags.size === 0) return []

  return Object.values(state.positions)
    .filter(position =>
      position.moves.length > 0 &&
      hasSelectedPositionOrMoveTag(state, position.id, selectedTags) &&
      (includeFutureReviews ||
        !state.reviewSchedule[position.id] ||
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
  const selectedTags = getSelectedStudyTags(state, selectedTagIds)
  const dueDates = Object.values(state.positions)
    .filter(position =>
      position.moves.length > 0 &&
      hasSelectedPositionOrMoveTag(state, position.id, selectedTags) &&
      state.reviewSchedule[position.id]
    )
    .map(position => state.reviewSchedule[position.id].dueAt)
    .sort()

  return dueDates[0] || null
}
