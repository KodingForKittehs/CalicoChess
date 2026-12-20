import { describe, expect, it } from 'vitest'
import {
  getPropagatedEvaluation,
  getPropagatedEvaluationResult,
  parseEvaluationScore
} from './evaluation'
import type { PositionNode } from './appState'

function position(
  id: string,
  turn: 'w' | 'b',
  moves: PositionNode['moves'] = [],
  evaluation?: string
): PositionNode {
  return {
    id,
    fen: `8/8/8/8/8/8/8/8 ${turn} - - 0 1`,
    moves,
    evaluation
  }
}

describe('evaluation utilities', () => {
  it('parses only finite numeric pawn scores', () => {
    expect(parseEvaluationScore('+0.5')).toBe(0.5)
    expect(parseEvaluationScore('-1.25')).toBe(-1.25)
    expect(parseEvaluationScore('=')).toBeUndefined()
    expect(parseEvaluationScore('0.5 pawns')).toBeUndefined()
    expect(parseEvaluationScore('Infinity')).toBeUndefined()
  })

  it('chooses the best white-perspective score for the side to move', () => {
    const positions = {
      white: position('white', 'w', [
        { san: 'a', uci: 'a', targetPositionId: 'positive' },
        { san: 'b', uci: 'b', targetPositionId: 'negative' }
      ]),
      black: position('black', 'b', [
        { san: 'a', uci: 'a', targetPositionId: 'positive' },
        { san: 'b', uci: 'b', targetPositionId: 'negative' }
      ]),
      positive: position('positive', 'b', [], '0.8'),
      negative: position('negative', 'b', [], '-0.3')
    }

    expect(getPropagatedEvaluation('white', positions)).toBe(0.8)
    expect(getPropagatedEvaluation('black', positions)).toBe(-0.3)
    expect(getPropagatedEvaluationResult('white', positions)).toEqual({
      score: 0.8,
      sourcePositionId: 'positive'
    })
  })

  it('uses manual evaluations as anchors and stops safely at cycles', () => {
    const positions = {
      current: position('current', 'w', [
        { san: 'a', uci: 'a', targetPositionId: 'manual' },
        { san: 'b', uci: 'b', targetPositionId: 'cycle' }
      ]),
      manual: position('manual', 'b', [], '-0.4'),
      cycle: position('cycle', 'b', [
        { san: 'back', uci: 'back', targetPositionId: 'current' }
      ])
    }

    expect(getPropagatedEvaluation('current', positions)).toBe(-0.4)
    expect(getPropagatedEvaluation('cycle', positions)).toBe(-0.4)
    expect(getPropagatedEvaluationResult('current', positions)).toEqual({
      score: -0.4,
      sourcePositionId: 'manual'
    })
  })

  it('calculates child scores even when the current position has a manual score', () => {
    const positions = {
      current: position('current', 'w', [
        { san: 'a', uci: 'a', targetPositionId: 'manual' }
      ], '0.2'),
      manual: position('manual', 'b', [], '0.6')
    }

    expect(getPropagatedEvaluation('current', positions)).toBe(0.6)
    expect(getPropagatedEvaluationResult('current', positions)?.sourcePositionId).toBe('manual')
  })
})
