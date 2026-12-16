import type { PositionNode } from './appState'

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

export function getPropagatedEvaluation(
  positionId: string,
  positions: Record<string, PositionNode>
): number | undefined {
  const evaluatedPositions = new Map<string, number | undefined>()
  const visiting = new Set<string>()

  const evaluate = (id: string): number | undefined => {
    if (evaluatedPositions.has(id)) return evaluatedPositions.get(id)
    if (visiting.has(id)) return undefined

    const position = positions[id]
    if (!position) return undefined

    const manualScore = parseEvaluationScore(position.evaluation)
    if (manualScore !== undefined) {
      evaluatedPositions.set(id, manualScore)
      return manualScore
    }

    if (position.moves.length === 0) {
      evaluatedPositions.set(id, undefined)
      return undefined
    }

    visiting.add(id)
    const childScores = position.moves
      .map(move => evaluate(move.targetPositionId))
      .filter((score): score is number => score !== undefined)
    visiting.delete(id)

    const sideToMove = position.fen.split(' ')[1]
    const propagatedScore = childScores.length === 0 || (sideToMove !== 'w' && sideToMove !== 'b')
      ? undefined
      : sideToMove === 'w'
        ? Math.max(...childScores)
        : Math.min(...childScores)

    evaluatedPositions.set(id, propagatedScore)
    return propagatedScore
  }

  const position = positions[positionId]
  if (!position || position.moves.length === 0) return undefined

  visiting.add(positionId)
  const childScores = position.moves
    .map(move => evaluate(move.targetPositionId))
    .filter((score): score is number => score !== undefined)
  visiting.delete(positionId)

  const sideToMove = position.fen.split(' ')[1]
  if (childScores.length === 0 || (sideToMove !== 'w' && sideToMove !== 'b')) {
    return undefined
  }

  return sideToMove === 'w' ? Math.max(...childScores) : Math.min(...childScores)
}
