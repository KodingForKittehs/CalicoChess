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

  it('imports comments for the current position, including within variations', () => {
    const result = importPgnIntoState(
      DEFAULT_STATE,
      '1.e4 {main line} e5 (1... c5 {variation note}) ; ignored comment\n2.Nf3!? *',
      'comments.pgn'
    )
    const afterE4 = new Chess()
    afterE4.move('e4')
    const afterE5 = new Chess(afterE4.fen())
    afterE5.move('e5')
    const afterC5 = new Chess(afterE4.fen())
    afterC5.move('c5')

    expect(result.movesAdded).toBe(4)
    expect(result.state.positions[positionIdFromFen(afterE4.fen())].comment).toBe('main line')
    expect(result.state.positions[positionIdFromFen(afterE5.fen())].comment).toBe('ignored comment')
    expect(result.state.positions[positionIdFromFen(afterC5.fen())].comment).toBe('variation note')
  })

  it('imports the comment from the nested variation in the supplied repertoire', () => {
    const result = importPgnIntoState(
      DEFAULT_STATE,
      '1.e4 e5 (1...e6 2.d4 c5 (2...d5 3.e5 c5 (3...b6 4.Nf3 c5 (4...Qd7 5.c3 { Bd3 might be met with ..Ba6 } 5...c5)))) *',
      'ct-all-repertoires.pgn'
    )
    const chess = new Chess()
    for (const san of ['e4', 'e6', 'd4', 'd5', 'e5', 'b6', 'Nf3', 'Qd7', 'c3']) {
      chess.move(san)
    }

    expect(result.state.positions[positionIdFromFen(chess.fen())].comment)
      .toBe('Bd3 might be met with ..Ba6')
  })

  it('preserves existing comments and does not add empty or duplicate comments', () => {
    const result = importPgnIntoState(
      DEFAULT_STATE,
      '{} {Starting position} {Imported note} 1.e4 *',
      'comments.pgn'
    )

    expect(result.state.positions[INITIAL_POSITION_ID].comment)
      .toBe('Starting position\nImported note')
  })

  it('does not duplicate repeated multiline comments', () => {
    const result = importPgnIntoState(
      DEFAULT_STATE,
      '1.e4 {First line\nsecond line} {First line\nsecond line} *',
      'comments.pgn'
    )
    const afterE4 = new Chess()
    afterE4.move('e4')

    expect(result.state.positions[positionIdFromFen(afterE4.fen())].comment)
      .toBe('First line\nsecond line')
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
