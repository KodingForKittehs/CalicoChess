import { describe, it, expect, beforeEach } from 'vitest'
import {
  DEFAULT_STATE,
  INITIAL_POSITION_ID,
  INITIAL_POSITION_FEN,
  getCurrentTheme,
  loadState,
  mergeImportedState,
  positionIdFromFen,
  resetState,
  saveState,
  exportState,
  THEMES
} from './appState'

describe('appState utility', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('creates a shared starting position and uses chess position identity without clocks', () => {
    expect(DEFAULT_STATE.positions[INITIAL_POSITION_ID].fen).toBe(INITIAL_POSITION_FEN)
    expect(positionIdFromFen(INITIAL_POSITION_FEN)).toBe(
      positionIdFromFen(`${INITIAL_POSITION_FEN.split(' ').slice(0, 4).join(' ')} 42 17`)
    )
    expect(positionIdFromFen(INITIAL_POSITION_FEN)).not.toBe(
      positionIdFromFen(INITIAL_POSITION_FEN.replace(' w ', ' b '))
    )
  })

  it('rejects FEN values with fewer than four fields', () => {
    expect(() => positionIdFromFen('invalid')).toThrow('Invalid FEN: expected at least four fields')
  })

  describe('loadState', () => {
    it('returns defaults when storage is empty', () => {
      const state = loadState()
      expect(state.version).toBe('1.0.0')
      expect(state.tags).toEqual([])
      expect(Object.keys(state.positions)).toEqual([INITIAL_POSITION_ID])
    })

    it('loads graph state and merges missing preferences from defaults', () => {
      localStorage.setItem('calicoChessGraphState', JSON.stringify({
        version: '1.0.0',
        preferences: { lightSquareColor: '#123456' },
        tags: [],
        positionTags: {},
        positions: { custom: { id: 'custom', fen: INITIAL_POSITION_FEN, moves: [] } }
      }))
      const state = loadState()
      expect(state.preferences.lightSquareColor).toBe('#123456')
      expect(state.preferences.darkSquareColor).toBe('#b58863')
      expect(state.positions.custom).toBeDefined()
      expect(state.currentPositionId).toBe(INITIAL_POSITION_ID)
    })

    it('loads persisted navigation history and trims it to the latest 50 positions', () => {
      const positionIds = Array.from({ length: 55 }, (_, index) => `position-${index}`)
      const positions = Object.fromEntries(positionIds.map(id => [
        id,
        { id, fen: INITIAL_POSITION_FEN, moves: [] }
      ]))
      localStorage.setItem('calicoChessGraphState', JSON.stringify({
        ...DEFAULT_STATE,
        positions: { ...DEFAULT_STATE.positions, ...positions },
        currentPositionId: positionIds[54],
        positionHistory: [INITIAL_POSITION_ID, ...positionIds],
        positionHistoryIndex: 55
      }))

      const state = loadState()
      expect(state.positionHistory).toHaveLength(50)
      expect(state.positionHistory[0]).toBe('position-5')
      expect(state.positionHistory[state.positionHistory.length - 1]).toBe('position-54')
      expect(state.positionHistoryIndex).toBe(49)
    })

    it('drops unsupported fields from persisted state', () => {
      localStorage.setItem('calicoChessGraphState', JSON.stringify({
        ...DEFAULT_STATE,
        unexpectedField: 'value'
      }))

      const state = loadState()
      expect(state).not.toHaveProperty('unexpectedField')
      saveState(state)
      expect(JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}'))
        .not.toHaveProperty('unexpectedField')
    })

    it('removes the obsolete main-line flag from persisted moves', () => {
      localStorage.setItem('calicoChessGraphState', JSON.stringify({
        ...DEFAULT_STATE,
        positions: {
          ...DEFAULT_STATE.positions,
          [INITIAL_POSITION_ID]: {
            ...DEFAULT_STATE.positions[INITIAL_POSITION_ID],
            moves: [{
              san: 'e4',
              uci: 'e2e4',
              targetPositionId: 'after-e4',
              isMainLine: true
            }]
          }
        }
      }))

      const state = loadState()
      expect(state.positions[INITIAL_POSITION_ID].moves[0]).not.toHaveProperty('isMainLine')
      saveState(state)
      expect(
        JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
          .positions[INITIAL_POSITION_ID].moves[0]
      ).not.toHaveProperty('isMainLine')
    })

    it('returns defaults on invalid JSON', () => {
      localStorage.setItem('calicoChessGraphState', 'invalid json')
      expect(loadState().preferences.lightSquareColor).toBe('#f0d9b5')
    })
  })

  it('saves state with a refreshed last-modified timestamp', () => {
    const oldDate = '2020-01-01T00:00:00.000Z'
    saveState({ ...DEFAULT_STATE, lastModified: oldDate })
    const saved = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
    expect(saved.lastModified).not.toBe(oldDate)
    expect(saved.positions[INITIAL_POSITION_ID]).toBeDefined()
  })

  it('compresses large saved graphs and loads them transparently', () => {
    const positions = Object.fromEntries(Array.from({ length: 12000 }, (_, index) => {
      const id = `position-${index}`
      return [id, { id, fen: INITIAL_POSITION_FEN, moves: [] }]
    }))
    const largeState = { ...DEFAULT_STATE, positions }

    saveState(largeState)

    const stored = localStorage.getItem('calicoChessGraphState')!
    expect(stored.startsWith('lz:')).toBe(true)
    expect(stored.length).toBeLessThan(JSON.stringify(largeState).length)
    expect(loadState().positions['position-11999']).toEqual({
      id: 'position-11999',
      fen: INITIAL_POSITION_FEN,
      moves: []
    })
  })

  it('collapses tagged branches when loading an existing large graph', () => {
    const root = {
      ...DEFAULT_STATE.positions[INITIAL_POSITION_ID],
      moves: [
        { san: 'e4', uci: 'e2e4', targetPositionId: 'after-e4' },
        { san: 'd4', uci: 'd2d4', targetPositionId: 'after-d4' }
      ]
    }
    const positions = Object.fromEntries(Array.from({ length: 1000 }, (_, index) => {
      const id = `unrelated-${index}`
      return [id, { id, fen: INITIAL_POSITION_FEN, moves: [] }]
    }))
    localStorage.setItem('calicoChessGraphState', JSON.stringify({
      ...DEFAULT_STATE,
      positions: { ...positions, [INITIAL_POSITION_ID]: root },
      tags: [{
        id: 'repertoire',
        name: 'Repertoire',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z'
      }],
      moveTags: {
        [INITIAL_POSITION_ID]: {
          'e2e4': ['repertoire'],
          'd2d4': ['repertoire']
        }
      }
    }))

    expect(loadState().collapsedMoveTreeNodes).toContain(INITIAL_POSITION_ID)
  })

  it('resets to the empty graph defaults', () => {
    saveState({
      ...DEFAULT_STATE,
      preferences: { ...DEFAULT_STATE.preferences, lightSquareColor: '#123456' }
    })
    resetState()
    expect(loadState().preferences.lightSquareColor).toBe('#f0d9b5')
    expect(loadState().tags).toEqual([])
  })

  it('merges imported state without replacing existing data or duplicating tags and comments', () => {
    const rootPosition = DEFAULT_STATE.positions[INITIAL_POSITION_ID]
    const localTag = {
      id: 'local-tag',
      name: 'Local repertoire',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z'
    }
    const existing = {
      ...DEFAULT_STATE,
      preferences: { ...DEFAULT_STATE.preferences, lightSquareColor: '#123456' },
      positions: {
        [INITIAL_POSITION_ID]: {
          ...rootPosition,
          comment: 'Local note',
          evaluation: '0.2',
          moves: [{
            san: 'e4',
            uci: 'e2e4',
            targetPositionId: 'after-e4',
            comment: 'Local move'
          }]
        },
        'after-e4': { id: 'after-e4', fen: INITIAL_POSITION_FEN, moves: [] }
      },
      tags: [localTag],
      positionTags: { [INITIAL_POSITION_ID]: ['local-tag'] },
      moveTags: { [INITIAL_POSITION_ID]: { 'e2e4': ['local-tag'] } },
      reviewSchedule: {
        [INITIAL_POSITION_ID]: {
          repetitions: 1,
          intervalDays: 1,
          easeFactor: 2.5,
          dueAt: '2026-01-02T00:00:00.000Z',
          attempts: 1,
          successes: 1,
          failures: 0,
          lastReviewedAt: '2026-01-01T00:00:00.000Z'
        }
      },
      currentPositionId: INITIAL_POSITION_ID
    }
    const imported = {
      ...DEFAULT_STATE,
      preferences: { ...DEFAULT_STATE.preferences, lightSquareColor: '#abcdef' },
      positions: {
        [INITIAL_POSITION_ID]: {
          ...rootPosition,
          comment: 'Local note\nImported note',
          evaluation: '0.8',
          moves: [
            {
              san: 'e4',
              uci: 'e2e4',
              targetPositionId: 'after-e4',
              comment: 'Local move\nImported move'
            },
            { san: 'd4', uci: 'd2d4', targetPositionId: 'after-d4' }
          ]
        },
        'after-e4': { id: 'after-e4', fen: INITIAL_POSITION_FEN, moves: [] },
        'after-d4': {
          id: 'after-d4',
          fen: INITIAL_POSITION_FEN,
          moves: [],
          comment: 'New position'
        }
      },
      tags: [
        { ...localTag, id: 'imported-local-tag', name: 'Local repertoire' },
        {
          id: 'imported-tag',
          name: 'Imported repertoire',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z'
        }
      ],
      positionTags: {
        [INITIAL_POSITION_ID]: ['imported-local-tag', 'imported-tag'],
        'after-d4': ['imported-tag']
      },
      moveTags: {
        [INITIAL_POSITION_ID]: {
          'e2e4': ['imported-local-tag', 'imported-tag']
        }
      },
      reviewSchedule: {
        [INITIAL_POSITION_ID]: {
          repetitions: 9,
          intervalDays: 30,
          easeFactor: 3,
          dueAt: '2026-02-01T00:00:00.000Z',
          attempts: 9,
          successes: 9,
          failures: 0,
          lastReviewedAt: '2026-01-01T00:00:00.000Z'
        }
      },
      collapsedMoveTreeNodes: ['after-d4'],
      currentPositionId: 'after-d4'
    }

    const merged = mergeImportedState(existing, imported)

    expect(merged.preferences.lightSquareColor).toBe('#123456')
    expect(merged.positions[INITIAL_POSITION_ID].comment).toBe('Local note\nImported note')
    expect(merged.positions[INITIAL_POSITION_ID].evaluation).toBe('0.2')
    expect(merged.positions[INITIAL_POSITION_ID].moves).toEqual([
      {
        san: 'e4',
        uci: 'e2e4',
        targetPositionId: 'after-e4',
        comment: 'Local move\nImported move'
      },
      { san: 'd4', uci: 'd2d4', targetPositionId: 'after-d4' }
    ])
    expect(merged.positions['after-d4'].comment).toBe('New position')
    expect(merged.tags.map(tag => tag.id)).toEqual(['local-tag', 'imported-tag'])
    expect(merged.positionTags[INITIAL_POSITION_ID]).toEqual(['local-tag', 'imported-tag'])
    expect(merged.positionTags['after-d4']).toEqual(['imported-tag'])
    expect(merged.moveTags[INITIAL_POSITION_ID]['e2e4']).toEqual(['local-tag', 'imported-tag'])
    expect(merged.reviewSchedule[INITIAL_POSITION_ID].attempts).toBe(1)
    expect(merged.collapsedMoveTreeNodes).toContain('after-d4')
    expect(merged.currentPositionId).toBe(INITIAL_POSITION_ID)
  })

  it('merges distinct review attempts once and replays the combined schedule', () => {
    const baseline = {
      repetitions: 1,
      intervalDays: 1,
      easeFactor: 2.5,
      dueAt: '2026-01-02T00:00:00.000Z',
      attempts: 4,
      successes: 3,
      failures: 1,
      lastReviewedAt: '2026-01-01T00:00:00.000Z'
    }
    const existing = {
      ...DEFAULT_STATE,
      reviewSchedule: { [INITIAL_POSITION_ID]: baseline },
      reviewHistory: {
        [INITIAL_POSITION_ID]: {
          baseline,
          attempts: [{
            id: 'pc-attempt',
            succeeded: true,
            reviewedAt: '2026-01-03T00:00:00.000Z'
          }]
        }
      }
    }
    const imported = {
      ...DEFAULT_STATE,
      reviewSchedule: { [INITIAL_POSITION_ID]: baseline },
      reviewHistory: {
        [INITIAL_POSITION_ID]: {
          baseline,
          attempts: [
            {
              id: 'tablet-attempt-1',
              succeeded: true,
              reviewedAt: '2026-01-02T00:00:00.000Z'
            },
            {
              id: 'tablet-attempt-2',
              succeeded: false,
              reviewedAt: '2026-01-04T00:00:00.000Z'
            }
          ]
        }
      }
    }

    const merged = mergeImportedState(existing, imported)
    const mergedAgain = mergeImportedState(merged, imported)

    expect(merged.reviewHistory[INITIAL_POSITION_ID].attempts).toHaveLength(3)
    expect(merged.reviewSchedule[INITIAL_POSITION_ID]).toMatchObject({
      attempts: 7,
      successes: 5,
      failures: 2,
      repetitions: 0,
      easeFactor: 2.3,
      lastReviewedAt: '2026-01-04T00:00:00.000Z'
    })
    expect(mergedAgain.reviewHistory[INITIAL_POSITION_ID].attempts).toHaveLength(3)
    expect(mergedAgain.reviewSchedule[INITIAL_POSITION_ID]).toEqual(
      merged.reviewSchedule[INITIAL_POSITION_ID]
    )
  })

  it('imports review attempts for a position without a previous schedule', () => {
    const imported = {
      ...DEFAULT_STATE,
      reviewSchedule: {
        [INITIAL_POSITION_ID]: {
          repetitions: 1,
          intervalDays: 1,
          easeFactor: 2.5,
          dueAt: '2026-01-02T00:00:00.000Z',
          attempts: 1,
          successes: 1,
          failures: 0,
          lastReviewedAt: '2026-01-01T00:00:00.000Z'
        }
      },
      reviewHistory: {
        [INITIAL_POSITION_ID]: {
          baseline: null,
          attempts: [
            {
              id: 'first-attempt',
              succeeded: true,
              reviewedAt: '2026-01-01T00:00:00.000Z'
            },
            {
              id: 'second-attempt',
              succeeded: false,
              reviewedAt: '2026-01-02T00:00:00.000Z'
            }
          ]
        }
      }
    }

    const merged = mergeImportedState(DEFAULT_STATE, imported)

    expect(merged.reviewSchedule[INITIAL_POSITION_ID]).toMatchObject({
      attempts: 2,
      successes: 1,
      failures: 1,
      repetitions: 0
    })
  })

  it('returns the configured theme or the default fallback', () => {
    const state = loadState()
    state.preferences.theme = 'dark'
    expect(getCurrentTheme(state)).toBe(THEMES.dark)
    state.preferences.theme = 'missing'
    expect(getCurrentTheme(state)).toBe(THEMES.calico)
  })

  it('exports state through a download link', () => {
    global.URL.createObjectURL = vi.fn(() => 'blob:mock-url')
    global.URL.revokeObjectURL = vi.fn()
    const createElementSpy = vi.spyOn(document, 'createElement')
    const appendChildSpy = vi.spyOn(document.body, 'appendChild').mockImplementation(node => node)
    const removeChildSpy = vi.spyOn(document.body, 'removeChild').mockImplementation(node => node)
    const mockLink = document.createElement('a')
    const clickSpy = vi.spyOn(mockLink, 'click').mockImplementation(() => {})
    createElementSpy.mockReturnValue(mockLink)

    exportState()

    expect(createElementSpy).toHaveBeenCalledWith('a')
    expect(clickSpy).toHaveBeenCalled()
    createElementSpy.mockRestore()
    appendChildSpy.mockRestore()
    removeChildSpy.mockRestore()
  })
})
