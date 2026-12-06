import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  DEFAULT_STATE,
  INITIAL_POSITION_ID,
  INITIAL_POSITION_FEN,
  getCurrentTheme,
  loadState,
  positionIdFromFen,
  resetState,
  saveState,
  updateLockWindowResizing,
  updatePreferences,
  updateSwapBoardExplorer,
  updateTheme,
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

  it('updates preferences without replacing other values', () => {
    updatePreferences({ lightSquareColor: '#123456' })
    updatePreferences({ darkSquareColor: '#abcdef' })
    const state = loadState()
    expect(state.preferences.lightSquareColor).toBe('#123456')
    expect(state.preferences.darkSquareColor).toBe('#abcdef')
    expect(state.preferences.boardSize).toBe(480)
  })

  it('resets to the empty graph defaults', () => {
    updatePreferences({ lightSquareColor: '#123456' })
    resetState()
    expect(loadState().preferences.lightSquareColor).toBe('#f0d9b5')
    expect(loadState().tags).toEqual([])
  })

  it('updates valid theme names and rejects invalid ones', () => {
    updateTheme('dark')
    expect(loadState().preferences.theme).toBe('dark')

    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    updateTheme('missing')
    expect(consoleErrorSpy).toHaveBeenCalledWith('Theme "missing" not found')
    expect(loadState().preferences.theme).toBe('dark')
    consoleErrorSpy.mockRestore()
  })

  it('updates board and window preferences', () => {
    updateSwapBoardExplorer(true)
    updateLockWindowResizing(true)
    const state = loadState()
    expect(state.preferences.swapBoardExplorer).toBe(true)
    expect(state.preferences.lockWindowResizing).toBe(true)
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
