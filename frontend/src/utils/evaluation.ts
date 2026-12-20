import type { PositionNode } from './appState'

export interface PropagatedEvaluation {
  score: number
  sourcePositionId: string
}

export function parseEvaluationScore(evaluation?: string): number | undefined {
  if (!evaluation || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(evaluation.trim())) {
    return undefined
  }

  const score = Number(evaluation)
  return Number.isFinite(score) ? score : undefined
}

export function formatEvaluationScore(score: number): string {
  return `${score > 0 ? '+' : ''}${score}`
}

export function getPropagatedEvaluationResult(
  positionId: string,
  positions: Record<string, PositionNode>
): PropagatedEvaluation | undefined {
  const evaluatedPositions = new Map<string, PropagatedEvaluation | undefined>()
  const visiting = new Set<string>()

  const evaluate = (id: string): PropagatedEvaluation | undefined => {
    if (evaluatedPositions.has(id)) return evaluatedPositions.get(id)
    if (visiting.has(id)) return undefined

    const position = positions[id]
    if (!position) return undefined

    const manualScore = parseEvaluationScore(position.evaluation)
    if (manualScore !== undefined) {
      const manualEvaluation = { score: manualScore, sourcePositionId: id }
      evaluatedPositions.set(id, manualEvaluation)
      return manualEvaluation
    }

    if (position.moves.length === 0) {
      evaluatedPositions.set(id, undefined)
      return undefined
    }

    visiting.add(id)
    const childEvaluations = position.moves
      .map(move => evaluate(move.targetPositionId))
      .filter((evaluation): evaluation is PropagatedEvaluation => evaluation !== undefined)
    visiting.delete(id)

    const propagatedEvaluation = getBestEvaluation(position, childEvaluations)
    evaluatedPositions.set(id, propagatedEvaluation)
    return propagatedEvaluation
  }

  const position = positions[positionId]
  if (!position || position.moves.length === 0) return undefined

  visiting.add(positionId)
  const childEvaluations = position.moves
    .map(move => evaluate(move.targetPositionId))
    .filter((evaluation): evaluation is PropagatedEvaluation => evaluation !== undefined)
  visiting.delete(positionId)

  return getBestEvaluation(position, childEvaluations)
}

export function getPropagatedEvaluation(
  positionId: string,
  positions: Record<string, PositionNode>
): number | undefined {
  return getPropagatedEvaluationResult(positionId, positions)?.score
}

function getBestEvaluation(
  position: PositionNode,
  evaluations: PropagatedEvaluation[]
): PropagatedEvaluation | undefined {
  const sideToMove = position.fen.split(' ')[1]
  if (evaluations.length === 0 || (sideToMove !== 'w' && sideToMove !== 'b')) {
    return undefined
  }

  return evaluations.reduce((best, evaluation) => (
    sideToMove === 'w'
      ? evaluation.score > best.score
      : evaluation.score < best.score
  ) ? evaluation : best)
}
