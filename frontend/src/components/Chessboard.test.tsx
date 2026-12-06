import { describe, it, expect, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { renderWithProvider } from '../test/testUtils'
import Chessboard from './Chessboard'
import { DEFAULT_STATE, INITIAL_POSITION_FEN, INITIAL_POSITION_ID } from '../utils/appState'

vi.mock('react-chessboard', () => ({
  Chessboard: ({ options }: {
    options: {
      onPieceDrop?: (args: { piece: string; sourceSquare: string; targetSquare: string | null }) => boolean
      onSquareClick?: (args: { piece: { pieceType: string } | null; square: string }) => void
      squareStyles?: Record<string, {
        backgroundColor?: string
        backgroundImage?: string
        boxShadow?: string
      }>
    }
  }) => (
    <>
      <button
        data-testid="mock-board"
        onClick={() => options.onPieceDrop?.({ piece: 'wP', sourceSquare: 'e2', targetSquare: 'e4' })}
      >
        Board
      </button>
      {['e2', 'd2', 'e4', 'd4', 'e7', 'not-a-square'].map(square => (
        <button
          key={square}
          data-testid={`square-${square}`}
          data-highlighted={Boolean(options.squareStyles?.[square])}
          onClick={() => options.onSquareClick?.({
            piece: ['e2', 'd2'].includes(square)
              ? { pieceType: 'wP' }
              : square === 'e7' ? { pieceType: 'bP' } : null,
            square
          })}
        >
          {square}
        </button>
      ))}
    </>
  )
}))

describe('Chessboard', () => {
  it('renders the board and shared graph controls', () => {
    const { container } = renderWithProvider(<Chessboard />)
    expect(container.querySelector('.chessboard-container')).toBeInTheDocument()
    expect(screen.getByTestId('mock-board')).toBeInTheDocument()
    expect(screen.queryByText(/Shared graph/)).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('White to move')
    expect(screen.getByTitle('Back to previous position')).toBeDisabled()
    expect(screen.getByTitle('Back to previous position')).toHaveTextContent('<')
    expect(screen.getByTitle('Forward to next position')).toBeDisabled()
  })

  it('does nothing if back is activated without an incoming move', () => {
    renderWithProvider(<Chessboard />)
    const backButton = screen.getByTitle('Back to previous position')
    backButton.removeAttribute('disabled')

    fireEvent.click(backButton)

    expect(JSON.parse(localStorage.getItem('calicoChessGraphState')!).currentPositionId)
      .toBe(INITIAL_POSITION_ID)
  })

  it('renders resize handle and clamps board size while dragging', () => {
    const onBoardSizeChange = vi.fn()
    const { container } = renderWithProvider(
      <Chessboard boardSize={480} onBoardSizeChange={onBoardSizeChange} />
    )
    const resizeHandle = container.querySelector('.resize-handle') as HTMLElement

    fireEvent.mouseDown(resizeHandle, { clientX: 100, clientY: 100 })
    fireEvent.mouseMove(document, { clientX: 1000, clientY: 1000 })
    fireEvent.mouseUp(document)

    expect(onBoardSizeChange).toHaveBeenLastCalledWith(800)
  })

  it('flips the board and persists the orientation preference', async () => {
    renderWithProvider(<Chessboard />)
    fireEvent.click(screen.getByTitle('Flip board'))

    const { waitFor } = await import('@testing-library/react')
    await waitFor(() => {
      const savedState = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
      expect(savedState.preferences.boardOrientation).toBe('black')
    })
  })

  it('returns to the initial position using Reset', () => {
    renderWithProvider(<Chessboard />)
    fireEvent.click(screen.getByTitle('Reset to starting position'))
    expect(screen.getByRole('status')).toHaveTextContent('White to move')
  })

  it('adds a shared move, tags the target, and can navigate back and forward', async () => {
    const tag = { id: 'tag-1', name: 'Opening', createdAt: '', updatedAt: '' }
    renderWithProvider(<Chessboard />, {
      tags: [tag],
      selectedTagId: tag.id
    })

    fireEvent.click(screen.getByTestId('mock-board'))
    expect(screen.getByRole('status')).toHaveTextContent('Black to move')
    const { waitFor } = await import('@testing-library/react')
    await waitFor(() => {
      const state = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
      expect(Object.keys(state.positions)).toHaveLength(2)
      expect(state.positions[Object.keys(state.positions).find(id => id !== state.currentPositionId)].moves[0].san)
        .toBe('e4')
      expect(state.positionTags[state.currentPositionId]).toEqual([tag.id])
    })

    fireEvent.click(screen.getByTitle('Back to previous position'))
    await waitFor(() => {
      const state = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
      expect(state.currentPositionId).toBe(INITIAL_POSITION_ID)
    })
    expect(screen.getByTitle('Back to previous position')).toBeDisabled()
    expect(screen.getByTitle('Forward to next position')).toBeEnabled()

    fireEvent.click(screen.getByTitle('Forward to next position'))
    await waitFor(() => {
      const state = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
      expect(state.currentPositionId).not.toBe(INITIAL_POSITION_ID)
    })
    expect(screen.getByRole('status')).toHaveTextContent('Black to move')
  })

  it('shows a modal to select an incoming move when multiple positions lead here', () => {
    const firstSourceId = 'first-source'
    const secondSourceId = 'second-source'
    renderWithProvider(<Chessboard />, {
      ...DEFAULT_STATE,
      positions: {
        ...DEFAULT_STATE.positions,
        [firstSourceId]: {
          id: firstSourceId,
          fen: INITIAL_POSITION_FEN,
          moves: [{ san: 'First', uci: 'a2a3', targetPositionId: INITIAL_POSITION_ID }]
        },
        [secondSourceId]: {
          id: secondSourceId,
          fen: INITIAL_POSITION_FEN,
          moves: [{ san: 'Second', uci: 'b2b3', targetPositionId: INITIAL_POSITION_ID }]
        }
      }
    })

    fireEvent.click(screen.getByTitle('Back to previous position'))

    expect(screen.getByRole('dialog', { name: 'Choose a previous position' })).toBeInTheDocument()
    expect(screen.getByText('First')).toBeInTheDocument()
    expect(screen.getByText('Second')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Second/ }))

    expect(JSON.parse(localStorage.getItem('calicoChessGraphState')!).currentPositionId)
      .toBe(secondSourceId)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('shows a modal to select an outgoing move when multiple moves leave here', () => {
    const firstTargetId = 'first-target'
    const secondTargetId = 'second-target'
    renderWithProvider(<Chessboard />, {
      ...DEFAULT_STATE,
      positions: {
        ...DEFAULT_STATE.positions,
        [INITIAL_POSITION_ID]: {
          ...DEFAULT_STATE.positions[INITIAL_POSITION_ID],
          moves: [
            { san: 'First', uci: 'a2a3', targetPositionId: firstTargetId },
            { san: 'Second', uci: 'b2b3', targetPositionId: secondTargetId }
          ]
        },
        [firstTargetId]: { id: firstTargetId, fen: INITIAL_POSITION_FEN, moves: [] },
        [secondTargetId]: { id: secondTargetId, fen: INITIAL_POSITION_FEN, moves: [] }
      }
    })

    fireEvent.click(screen.getByTitle('Forward to next position'))

    expect(screen.getByRole('dialog', { name: 'Choose a next position' })).toBeInTheDocument()
    expect(screen.getByText('First')).toBeInTheDocument()
    expect(screen.getByText('Second')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Second/ }))

    expect(JSON.parse(localStorage.getItem('calicoChessGraphState')!).currentPositionId)
      .toBe(secondTargetId)
  })

  it('stays on the current position when move selection is canceled', () => {
    const firstTargetId = 'first-target'
    const secondTargetId = 'second-target'
    renderWithProvider(<Chessboard />, {
      ...DEFAULT_STATE,
      positions: {
        ...DEFAULT_STATE.positions,
        [INITIAL_POSITION_ID]: {
          ...DEFAULT_STATE.positions[INITIAL_POSITION_ID],
          moves: [
            { san: 'First', uci: 'a2a3', targetPositionId: firstTargetId },
            { san: 'Second', uci: 'b2b3', targetPositionId: secondTargetId }
          ]
        },
        [firstTargetId]: { id: firstTargetId, fen: INITIAL_POSITION_FEN, moves: [] },
        [secondTargetId]: { id: secondTargetId, fen: INITIAL_POSITION_FEN, moves: [] }
      }
    })

    const forwardButton = screen.getByTitle('Forward to next position')
    fireEvent.click(forwardButton)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('calicoChessGraphState')!).currentPositionId)
      .toBe(INITIAL_POSITION_ID)
  })

  it('moves by selecting a source square and clicking a legal destination', async () => {
    renderWithProvider(<Chessboard />)

    fireEvent.click(screen.getByTestId('square-e2'))
    expect(screen.getByTestId('square-e2')).toHaveAttribute('data-highlighted', 'true')
    expect(screen.getByTestId('square-e4')).toHaveAttribute('data-highlighted', 'true')

    fireEvent.click(screen.getByTestId('square-d4'))
    expect(screen.getByTestId('square-e2')).toHaveAttribute('data-highlighted', 'true')

    fireEvent.click(screen.getByTestId('square-e4'))
    const { waitFor } = await import('@testing-library/react')
    await waitFor(() => {
      const state = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
      expect(Object.keys(state.positions)).toHaveLength(2)
      expect(state.positions[Object.keys(state.positions).find(id => id !== state.currentPositionId)].moves[0].san)
        .toBe('e4')
    })
    expect(screen.getByTestId('square-e2')).toHaveAttribute('data-highlighted', 'false')
  })

  it('lets you deselect or switch the selected source square', async () => {
    renderWithProvider(<Chessboard />)

    fireEvent.click(screen.getByTestId('square-not-a-square'))
    fireEvent.click(screen.getByTestId('square-e4'))
    fireEvent.click(screen.getByTestId('square-e7'))
    expect(screen.getByTestId('square-e2')).toHaveAttribute('data-highlighted', 'false')

    fireEvent.click(screen.getByTestId('square-e2'))
    fireEvent.click(screen.getByTestId('square-e2'))
    expect(screen.getByTestId('square-e2')).toHaveAttribute('data-highlighted', 'false')

    fireEvent.click(screen.getByTestId('square-e2'))
    fireEvent.click(screen.getByTestId('square-d2'))
    expect(screen.getByTestId('square-e2')).toHaveAttribute('data-highlighted', 'false')
    expect(screen.getByTestId('square-d2')).toHaveAttribute('data-highlighted', 'true')

    fireEvent.click(screen.getByTestId('square-d4'))
    const { waitFor } = await import('@testing-library/react')
    await waitFor(() => {
      const state = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
      expect(Object.keys(state.positions)).toHaveLength(2)
      expect(state.positions[Object.keys(state.positions).find(id => id !== state.currentPositionId)].moves[0].san)
        .toBe('d4')
    })
  })

  it('submits legal moves for study without changing the graph', () => {
    const onTrainingMove = vi.fn()
    const { container } = renderWithProvider(
      <Chessboard trainingMode onTrainingMove={onTrainingMove} />
    )

    fireEvent.click(screen.getByTestId('square-e2'))
    fireEvent.click(screen.getByTestId('square-e4'))

    expect(onTrainingMove).toHaveBeenCalledWith('e2e4')
    expect(container.querySelector('.editing-mode-controls')).not.toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}').positions[INITIAL_POSITION_ID].moves)
      .toEqual([])
  })
})
