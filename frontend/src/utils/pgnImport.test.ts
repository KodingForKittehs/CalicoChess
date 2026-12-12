import { describe, expect, it } from 'vitest'
import {
  DEFAULT_STATE,
  INITIAL_POSITION_ID,
  positionIdFromFen
} from './appState'
import { Chess } from 'chess.js'
import { importPgnIntoState } from './pgnImport'

describe('importPgnIntoState', () => {
  it('imports mainline and variation moves into the shared graph with a source tag', () => {
    const result = importPgnIntoState(
      DEFAULT_STATE,
      '[Event "Test"]\n\n1. e4 e5 (1... c5) 2. Nf3 *',
      'test-repertoire.pgn'
    )
    const afterE4 = new Chess()
    afterE4.move('e4')
    const afterE4Id = positionIdFromFen(afterE4.fen())
    const tagId = result.state.tags[0].id

    expect(result).toMatchObject({
      positionsAdded: 4,
      movesAdded: 4,
      tagName: 'test-repertoire'
    })
    expect(result.state.positions[INITIAL_POSITION_ID].moves.map(move => move.san))
      .toEqual(['e4'])
    expect(result.state.positions[afterE4Id].moves.map(move => move.san).sort())
      .toEqual(['c5', 'e5'])
    expect(result.state.moveTags[afterE4Id]['e7e5']).toEqual([tagId])
    expect(result.state.moveTags[afterE4Id]['c7c5']).toEqual([tagId])
    expect(DEFAULT_STATE.tags).toEqual([])
    expect(DEFAULT_STATE.positions[INITIAL_POSITION_ID].moves).toEqual([])
  })

  it('imports multiple games into one uniquely named repertoire tag', () => {
    const result = importPgnIntoState(
      {
        ...DEFAULT_STATE,
        tags: [{
          id: 'existing',
          name: 'repertoire',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z'
        }]
      },
      '[Event "One"]\n\n1. e4 *\n\n[Event "Two"]\n\n1. d4 *',
      'repertoire.pgn'
    )

    expect(result.tagName).toBe('repertoire (2)')
    expect(result.movesAdded).toBe(2)
    expect(result.state.positions[INITIAL_POSITION_ID].moves.map(move => move.san).sort())
      .toEqual(['d4', 'e4'])
  })

  it('starts large imported variations collapsed in the Move Tree', () => {
    const positions = Object.fromEntries(Array.from({ length: 1000 }, (_, index) => {
      const id = `unrelated-${index}`
      return [id, { id, fen: 'invalid but unused', moves: [] }]
    }))
    const largeState = {
      ...DEFAULT_STATE,
      positions: { ...DEFAULT_STATE.positions, ...positions }
    }
    const result = importPgnIntoState(largeState, '1. e4 (1. d4) *', 'large.pgn')

    expect(result.state.collapsedMoveTreeNodes).toContain(INITIAL_POSITION_ID)
  })

  it('ignores comments and annotation glyphs while parsing move numbers', () => {
    const result = importPgnIntoState(
      DEFAULT_STATE,
      '1.e4 {main line} e5 (1... c5 $1) ; ignored comment\n2.Nf3!? *',
      'comments.pgn'
    )

    expect(result.movesAdded).toBe(4)
  })

  it('rejects PGNs without moves and invalid SAN without mutating state', () => {
    expect(() => importPgnIntoState(DEFAULT_STATE, '[Event "Empty"]\n\n*', 'empty.pgn'))
      .toThrow('No moves found in PGN file')
    expect(() => importPgnIntoState(DEFAULT_STATE, '1. e5 *', 'invalid.pgn'))
      .toThrow('Invalid move in PGN: e5')
    expect(DEFAULT_STATE.tags).toEqual([])
    expect(DEFAULT_STATE.positions[INITIAL_POSITION_ID].moves).toEqual([])
  })

  it.each([
    ['{ unclosed', 'Unclosed PGN comment'],
    ['[Event "unclosed"', 'Unclosed PGN header'],
    ['[Event invalid]', 'Invalid PGN header'],
    ['1. e4)', 'Unexpected closing PGN variation'],
    ['1. e4 e5 (1... c5', 'Unclosed PGN variation'],
    ['[FEN "invalid"]\n\n1. e4', 'Invalid starting FEN in PGN'],
    [
      '[FEN "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1"]\n\n1... e5',
      'PGN starts from a position not present in the current graph'
    ]
  ])('reports malformed PGN input %s', (pgn, error) => {
    expect(() => importPgnIntoState(DEFAULT_STATE, pgn, 'malformed.pgn')).toThrow(error)
  })
})
