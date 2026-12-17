import { describe, it, expect, beforeEach, vi } from 'vitest'
import { screen, fireEvent, waitFor } from '@testing-library/react'
import { renderWithProvider } from '../test/testUtils'
import { useAppState } from './useAppState'
import { INITIAL_POSITION_ID } from '../utils/appState'

const afterE4Fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1'
const afterE4E5Fen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2'

function TestComponent() {
  const {
    state,
    updateLightSquareColor,
    updateDarkSquareColor,
    updateBoardSize,
    updateMoveExplorerDimensions,
    addTag,
    updateTag,
    deleteTag,
    togglePositionTag,
    toggleMoveTag,
    updatePositionComment,
    updateMoveComment,
    recordStudyAttempt,
    addMove,
    navigateToPosition,
    undoPositionNavigation,
    redoPositionNavigation,
    deletePosition,
    resetAppState
  } = useAppState()
  const tag = state.tags[0]

  return (
    <div>
      <div data-testid="light-color">{state.preferences.lightSquareColor}</div>
      <div data-testid="dark-color">{state.preferences.darkSquareColor}</div>
      <div data-testid="board-size">{state.preferences.boardSize}</div>
      <div data-testid="tag-count">{state.tags.length}</div>
      <div data-testid="position-count">{Object.keys(state.positions).length}</div>
      <div data-testid="current-position">{state.currentPositionId}</div>
      <div data-testid="history-index">{state.positionHistoryIndex}</div>
      <div data-testid="history-length">{state.positionHistory.length}</div>
      {tag && <div data-testid="tag-name">{tag.name}</div>}
      <button onClick={() => updateLightSquareColor('#ffffff')}>Change Light</button>
      <button onClick={() => updateDarkSquareColor('#000000')}>Change Dark</button>
      <button onClick={() => updateBoardSize(640)}>Change Size</button>
      <button onClick={() => updateMoveExplorerDimensions(400, 500)}>Resize Move Explorer</button>
      <button onClick={() => addTag('Opening')}>Add Tag</button>
      <button onClick={() => tag && updateTag(tag.id, { name: 'Updated' })}>Update Tag</button>
      <button onClick={() => tag && deleteTag(tag.id)}>Delete Tag</button>
      <button onClick={() => tag && togglePositionTag(INITIAL_POSITION_ID, tag.id)}>Toggle Position Tag</button>
      <button onClick={() => tag && toggleMoveTag(INITIAL_POSITION_ID, 'e2e4', tag.id)}>Toggle Move Tag</button>
      <button onClick={() => updatePositionComment('missing-position', 'Comment')}>Update Missing Position Comment</button>
      <button onClick={() => updateMoveComment(INITIAL_POSITION_ID, 'missing-uci', 'Comment')}>Update Missing Move Comment</button>
      <button onClick={() => recordStudyAttempt(INITIAL_POSITION_ID, true)}>Record Study Success</button>
      <button onClick={() => recordStudyAttempt('missing-position', true)}>Record Missing Position Study Attempt</button>
      <button onClick={() => {
        const targetId = addMove(INITIAL_POSITION_ID, afterE4Fen, 'e4', 'e2e4')
        navigateToPosition(targetId)
      }}>Add Move</button>
      <button onClick={() => {
        const targetId = addMove(INITIAL_POSITION_ID, afterE4Fen, 'e4', 'e2e4')
        navigateToPosition(targetId)
      }}>Add Duplicate Move</button>
      <button onClick={() => {
        const targetId = addMove(state.currentPositionId, afterE4E5Fen, 'e5', 'e7e5')
        navigateToPosition(targetId)
      }}>Add Continuation</button>
      <button onClick={() => navigateToPosition(INITIAL_POSITION_ID)}>Go To Root</button>
      <button onClick={undoPositionNavigation}>Undo Navigation</button>
      <button onClick={redoPositionNavigation}>Redo Navigation</button>
      <button onClick={() => deletePosition(state.currentPositionId)}>Delete Current Position</button>
      <button onClick={resetAppState}>Reset</button>
    </div>
  )
}

describe('AppStateContext', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('provides defaults and updates preferences', async () => {
    renderWithProvider(<TestComponent />)
    expect(screen.getByTestId('light-color')).toHaveTextContent('#f0d9b5')
    expect(screen.getByTestId('dark-color')).toHaveTextContent('#b58863')
    expect(screen.getByTestId('board-size')).toHaveTextContent('480')

    fireEvent.click(screen.getByText('Change Light'))
    fireEvent.click(screen.getByText('Change Dark'))
    fireEvent.click(screen.getByText('Change Size'))
    await waitFor(() => {
      expect(screen.getByTestId('light-color')).toHaveTextContent('#ffffff')
      expect(screen.getByTestId('dark-color')).toHaveTextContent('#000000')
      expect(screen.getByTestId('board-size')).toHaveTextContent('640')
    })
  })

  it('loads persisted state only once when resize updates rerender the provider', () => {
    const getItem = vi.spyOn(localStorage, 'getItem')
    renderWithProvider(<TestComponent />)

    fireEvent.click(screen.getByText('Resize Move Explorer'))

    expect(getItem).toHaveBeenCalledTimes(1)
  })

  it('persists preferences and resets to defaults', async () => {
    renderWithProvider(<TestComponent />)
    fireEvent.click(screen.getByText('Change Light'))
    await waitFor(() => {
      expect(JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}').preferences.lightSquareColor)
        .toBe('#ffffff')
    })

    fireEvent.click(screen.getByText('Reset'))
    await waitFor(() => expect(screen.getByTestId('light-color')).toHaveTextContent('#f0d9b5'))
  })

  it('creates, updates, and deletes tags', async () => {
    renderWithProvider(<TestComponent />)
    fireEvent.click(screen.getByText('Add Tag'))
    await waitFor(() => expect(screen.getByTestId('tag-count')).toHaveTextContent('1'))

    fireEvent.click(screen.getByText('Update Tag'))
    await waitFor(() => expect(screen.getByTestId('tag-name')).toHaveTextContent('Updated'))

    fireEvent.click(screen.getByText('Delete Tag'))
    await waitFor(() => {
      expect(screen.getByTestId('tag-count')).toHaveTextContent('0')
    })
  })

  it('stores shared positions without automatically assigning tags to graph moves', async () => {
    renderWithProvider(<TestComponent />)
    fireEvent.click(screen.getByText('Add Tag'))
    fireEvent.click(screen.getByText('Add Move'))

    await waitFor(() => {
      expect(screen.getByTestId('position-count')).toHaveTextContent('2')
      expect(screen.getByTestId('current-position')).not.toHaveTextContent(INITIAL_POSITION_ID)
    })
    const savedState = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
    expect(savedState.positions[INITIAL_POSITION_ID].moves[0].san).toBe('e4')
    expect(savedState.positionTags).toEqual({})

    fireEvent.click(screen.getByText('Go To Root'))
    await waitFor(() => expect(screen.getByTestId('current-position')).toHaveTextContent(INITIAL_POSITION_ID))
  })

  it('records navigation history and clears redo after navigating to a new position', async () => {
    renderWithProvider(<TestComponent />)
    fireEvent.click(screen.getByText('Add Move'))
    const afterE4PositionId = screen.getByTestId('current-position').textContent
    fireEvent.click(screen.getByText('Add Continuation'))
    fireEvent.click(screen.getByText('Undo Navigation'))
    expect(screen.getByTestId('current-position')).toHaveTextContent(afterE4PositionId || '')
    fireEvent.click(screen.getByText('Go To Root'))
    fireEvent.click(screen.getByText('Redo Navigation'))
    expect(screen.getByTestId('current-position')).toHaveTextContent(INITIAL_POSITION_ID)
    expect(screen.getByTestId('history-index')).toHaveTextContent('2')

    await waitFor(() => {
      const state = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
      expect(state.positionHistory).toHaveLength(3)
      expect(state.positionHistoryIndex).toBe(2)
    })
  })

  it('removes deleted positions from navigation history', () => {
    renderWithProvider(<TestComponent />)
    fireEvent.click(screen.getByText('Add Move'))
    fireEvent.click(screen.getByText('Delete Current Position'))

    expect(screen.getByTestId('current-position')).toHaveTextContent(INITIAL_POSITION_ID)
    expect(screen.getByTestId('history-length')).toHaveTextContent('1')
    expect(screen.getByTestId('history-index')).toHaveTextContent('0')
  })

  it('adds and removes a tag assignment on a position', async () => {
    renderWithProvider(<TestComponent />)
    fireEvent.click(screen.getByText('Add Tag'))
    fireEvent.click(screen.getByText('Toggle Position Tag'))
    await waitFor(() => {
      const state = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
      expect(state.positionTags[INITIAL_POSITION_ID]).toHaveLength(1)
    })

    fireEvent.click(screen.getByText('Toggle Position Tag'))
    await waitFor(() => {
      const state = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
      expect(state.positionTags[INITIAL_POSITION_ID]).toEqual([])
    })
  })

  it('ignores a position comment update when the position does not exist', async () => {
    renderWithProvider(<TestComponent />)
    fireEvent.click(screen.getByText('Update Missing Position Comment'))

    await waitFor(() => {
      const state = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
      expect(state.positions[INITIAL_POSITION_ID].comment).toBe('Starting position')
      expect(state.positions).not.toHaveProperty('missing-position')
    })
  })

  it('ignores a move comment update when the move does not exist', async () => {
    renderWithProvider(<TestComponent />)
    fireEvent.click(screen.getByText('Update Missing Move Comment'))

    await waitFor(() => {
      const state = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
      expect(state.positions[INITIAL_POSITION_ID].moves).toEqual([])
    })
  })

  it('persists spaced-repetition attempt outcomes', async () => {
    renderWithProvider(<TestComponent />)
    fireEvent.click(screen.getByText('Record Study Success'))
    fireEvent.click(screen.getByText('Record Study Success'))

    await waitFor(() => {
      const state = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
      expect(state.reviewSchedule[INITIAL_POSITION_ID]).toMatchObject({
        attempts: 2,
        successes: 2,
        failures: 0,
        repetitions: 2,
        intervalDays: 6
      })
      expect(state.reviewHistory[INITIAL_POSITION_ID]).toMatchObject({
        baseline: null,
        attempts: [
          { succeeded: true },
          {
            succeeded: true,
            reviewedAt: state.reviewSchedule[INITIAL_POSITION_ID].lastReviewedAt
          }
        ]
      })
    })
  })

  it('rejects study attempts for positions that do not exist', () => {
    renderWithProvider(<TestComponent />)

    expect(() => fireEvent.click(screen.getByText('Record Missing Position Study Attempt')))
      .toThrow('Position "missing-position" does not exist')
  })

  it('reuses an existing graph edge instead of duplicating its target position', async () => {
    renderWithProvider(<TestComponent />)
    fireEvent.click(screen.getByText('Add Move'))
    await waitFor(() => expect(screen.getByTestId('position-count')).toHaveTextContent('2'))

    fireEvent.click(screen.getByText('Add Duplicate Move'))
    await waitFor(() => {
      const state = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
      expect(Object.keys(state.positions)).toHaveLength(2)
      expect(state.positions[INITIAL_POSITION_ID].moves).toHaveLength(1)
    })
  })

  it('removes tag references when a tag is deleted', async () => {
    renderWithProvider(<TestComponent />)
    fireEvent.click(screen.getByText('Add Tag'))
    fireEvent.click(screen.getByText('Add Move'))
    fireEvent.click(screen.getByText('Toggle Position Tag'))
    fireEvent.click(screen.getByText('Toggle Move Tag'))
    await waitFor(() => {
      const state = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
      expect(state.positionTags[INITIAL_POSITION_ID]).toHaveLength(1)
      expect(state.moveTags[INITIAL_POSITION_ID]['e2e4']).toHaveLength(1)
    })
    fireEvent.click(screen.getByText('Delete Tag'))
    await waitFor(() => {
      const state = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
      expect(state.positionTags[INITIAL_POSITION_ID]).toEqual([])
      expect(state.moveTags[INITIAL_POSITION_ID]['e2e4']).toEqual([])
    })
  })
})
