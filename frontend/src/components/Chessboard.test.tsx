import { beforeEach, describe, it, expect, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProvider } from '../test/testUtils'
import Chessboard from './Chessboard'
import { DEFAULT_STATE, INITIAL_POSITION_FEN, INITIAL_POSITION_ID } from '../utils/appState'
import { playMoveSound } from '../utils/moveSound'

vi.mock('../utils/moveSound', () => ({
  playMoveSound: vi.fn()
}))

vi.mock('react-chessboard', () => ({
  Chessboard: ({ options }: {
    options: {
      onPieceDrop: (args: { piece: string; sourceSquare: string; targetSquare: string | null }) => boolean
      onSquareClick?: (args: { piece: { pieceType: string } | null; square: string }) => void
      squareStyles?: Record<string, {
        backgroundColor?: string
        backgroundImage?: string
        boxShadow?: string
      }>
      boardOrientation?: string
      position?: string
    }
  }) => (
    <>
      <button
        data-testid="mock-board"
        data-orientation={options.boardOrientation}
        data-position={options.position}
        onClick={event => {
          event.currentTarget.dataset.dropAccepted = String(options.onPieceDrop({
            piece: 'wP',
            sourceSquare: 'e2',
            targetSquare: 'e4'
          }))
        }}
      >
        Board
      </button>
      <button
        data-testid="mock-capture-board"
        onClick={() => options.onPieceDrop({
          piece: 'wP',
          sourceSquare: 'e4',
          targetSquare: 'd5'
        })}
      >
        Capture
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
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders the board and shared graph controls', () => {
    const { container } = renderWithProvider(<Chessboard />)
    expect(container.querySelector('.chessboard-container')).toBeInTheDocument()
    expect(screen.getByTestId('mock-board')).toBeInTheDocument()
    expect(screen.queryByText(/Shared graph/)).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('White to move')
    expect(screen.getByTitle('Undo position change')).toBeDisabled()
    expect(screen.getByTitle('Redo position change')).toBeDisabled()
    expect(screen.getByTitle('Undo position change')).toHaveTextContent('↶')
    expect(screen.getByTitle('Redo position change')).toHaveTextContent('↷')
    expect(screen.getByTitle('Back to previous position')).toBeDisabled()
    expect(screen.getByTitle('Back to previous position')).toHaveTextContent('<')
    expect(screen.getByTitle('Forward to next position')).toBeDisabled()
    expect(
      screen.getByTestId('mock-board').compareDocumentPosition(
        screen.getByTitle('Back to previous position')
      ) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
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

  it('flips the board in the main view and persists the orientation preference', async () => {
    renderWithProvider(<Chessboard />)
    fireEvent.click(screen.getByTitle('Flip board'))

    const { waitFor } = await import('@testing-library/react')
    await waitFor(() => {
      const savedState = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
      expect(savedState.preferences.boardOrientation).toBe('black')
    })
    expect(screen.getByTestId('mock-board')).toHaveAttribute('data-orientation', 'black')
  })

  it('opens the current position in Lichess analysis next to the flip control', () => {
    renderWithProvider(<Chessboard />)

    const flipButton = screen.getByTitle('Flip board')
    const analysisLink = screen.getByRole('link', { name: 'Open position in Lichess analysis' })
    expect(flipButton.compareDocumentPosition(analysisLink) & Node.DOCUMENT_POSITION_FOLLOWING)
      .toBeTruthy()
    expect(analysisLink).toHaveAttribute(
      'href',
      'https://lichess.org/analysis/fromPosition/rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR_w_KQkq_-_0_1'
    )
    expect(analysisLink).toHaveAttribute('target', '_blank')
    expect(analysisLink).toHaveAttribute('rel', 'noopener noreferrer')
  })

  it('does not render a manual flip control during study', () => {
    renderWithProvider(<Chessboard trainingMode />)
    expect(screen.queryByTitle('Flip board')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Open position in Lichess analysis' }))
      .not.toBeInTheDocument()
  })

  it('highlights the origin and destination squares of the last study move', () => {
    renderWithProvider(<Chessboard trainingMode lastMoveUci="e2e4" />)

    expect(screen.getByTestId('square-e2')).toHaveAttribute('data-highlighted', 'true')
    expect(screen.getByTestId('square-e4')).toHaveAttribute('data-highlighted', 'true')
    expect(screen.getByTestId('square-d2')).toHaveAttribute('data-highlighted', 'false')
  })

  it("shows the board from Black's point of view when Black is to move in study", () => {
    const blackToMovePositionId = 'black-to-move'
    renderWithProvider(<Chessboard trainingMode />, {
      ...DEFAULT_STATE,
      currentPositionId: blackToMovePositionId,
      positions: {
        ...DEFAULT_STATE.positions,
        [blackToMovePositionId]: {
          id: blackToMovePositionId,
          fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
          moves: []
        }
      }
    })

    expect(screen.getByTestId('mock-board')).toHaveAttribute('data-orientation', 'black')
    expect(screen.getByRole('status')).toHaveTextContent('Black to move')
  })

  it("shows the board from White's point of view when White is to move in study", () => {
    renderWithProvider(<Chessboard trainingMode />, {
      ...DEFAULT_STATE,
      preferences: {
        ...DEFAULT_STATE.preferences,
        boardOrientation: 'black'
      }
    })

    expect(screen.getByTestId('mock-board')).toHaveAttribute('data-orientation', 'white')
    expect(screen.getByRole('status')).toHaveTextContent('White to move')
  })

  it('returns to the initial position using Reset', () => {
    renderWithProvider(<Chessboard />)
    fireEvent.click(screen.getByTitle('Reset to starting position'))
    expect(screen.getByRole('status')).toHaveTextContent('White to move')
  })

  it('undoes and redoes visited positions from the board controls', () => {
    renderWithProvider(<Chessboard />)
    fireEvent.click(screen.getByTestId('mock-board'))
    expect(screen.getByTitle('Undo position change')).toBeEnabled()

    fireEvent.click(screen.getByTitle('Undo position change'))
    expect(screen.getByRole('status')).toHaveTextContent('White to move')
    expect(screen.getByTitle('Redo position change')).toBeEnabled()

    fireEvent.click(screen.getByTitle('Redo position change'))
    expect(screen.getByRole('status')).toHaveTextContent('Black to move')
    expect(screen.getByTitle('Redo position change')).toBeDisabled()
  })

  it('adds a shared move without automatically tagging the target and can navigate back and forward', async () => {
    const tag = { id: 'tag-1', name: 'Opening', createdAt: '', updatedAt: '' }
    renderWithProvider(<Chessboard />, {
      tags: [tag]
    })

    fireEvent.click(screen.getByTestId('mock-board'))
    expect(playMoveSound).toHaveBeenCalledWith(false)
    expect(screen.getByRole('status')).toHaveTextContent('Black to move')
    const { waitFor } = await import('@testing-library/react')
    await waitFor(() => {
      const state = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
      expect(Object.keys(state.positions)).toHaveLength(2)
      expect(state.positions[Object.keys(state.positions).find(id => id !== state.currentPositionId)].moves[0].san)
        .toBe('e4')
      expect(state.positionTags[state.currentPositionId]).toBeUndefined()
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

  it('plays the capture sound after a legal capturing move', () => {
    renderWithProvider(<Chessboard />, {
      ...DEFAULT_STATE,
      positions: {
        ...DEFAULT_STATE.positions,
        [INITIAL_POSITION_ID]: {
          ...DEFAULT_STATE.positions[INITIAL_POSITION_ID],
          fen: 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'
        }
      }
    })

    fireEvent.click(screen.getByTestId('mock-capture-board'))

    expect(playMoveSound).toHaveBeenCalledOnce()
    expect(playMoveSound).toHaveBeenCalledWith(true)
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

  it('chooses the first incoming move without a chooser when automatic selection is enabled', () => {
    const firstSourceId = 'first-source'
    const secondSourceId = 'second-source'
    renderWithProvider(<Chessboard />, {
      ...DEFAULT_STATE,
      preferences: {
        ...DEFAULT_STATE.preferences,
        autoSelectFirstMove: true
      },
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

    expect(screen.queryByRole('dialog', { name: 'Choose a previous position' })).not.toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('calicoChessGraphState')!).currentPositionId)
      .toBe(firstSourceId)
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

  it('chooses the first outgoing move without a chooser when automatic selection is enabled', () => {
    const firstTargetId = 'first-target'
    const secondTargetId = 'second-target'
    renderWithProvider(<Chessboard />, {
      ...DEFAULT_STATE,
      preferences: {
        ...DEFAULT_STATE.preferences,
        autoSelectFirstMove: true
      },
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

    expect(screen.queryByRole('dialog', { name: 'Choose a next position' })).not.toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('calicoChessGraphState')!).currentPositionId)
      .toBe(firstTargetId)
  })

  it('reorders outgoing moves from the next-position chooser', async () => {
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
    const dialog = screen.getByRole('dialog', { name: 'Choose a next position' })
    const choices = dialog.querySelectorAll<HTMLButtonElement>('.move-selection-choice')
    const dataTransfer = {
      effectAllowed: '',
      dropEffect: '',
      setData: vi.fn(),
      getData: vi.fn().mockReturnValue('')
    }

    fireEvent.dragStart(choices[0], { dataTransfer })
    fireEvent.dragOver(choices[1], { dataTransfer })
    expect(
      [...dialog.querySelectorAll('.move-selection-choice')].map(choice => choice.textContent)
    ).toEqual(['Second', 'First'])
    fireEvent.drop(choices[1], { dataTransfer })

    await waitFor(() => {
      const savedMoves = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
        .positions[INITIAL_POSITION_ID].moves
      expect(savedMoves.map((move: { uci: string }) => move.uci)).toEqual(['b2b3', 'a2a3'])
    })
  })

  it('navigates back and forward with the left and right arrow keys', async () => {
    renderWithProvider(<Chessboard />, {
      ...DEFAULT_STATE,
      positions: {
        ...DEFAULT_STATE.positions,
        [INITIAL_POSITION_ID]: {
          ...DEFAULT_STATE.positions[INITIAL_POSITION_ID],
          moves: [{ san: 'e4', uci: 'e2e4', targetPositionId: 'after-e4' }]
        },
        'after-e4': { id: 'after-e4', fen: INITIAL_POSITION_FEN, moves: [] }
      }
    })

    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(JSON.parse(localStorage.getItem('calicoChessGraphState')!).currentPositionId)
      .toBe('after-e4')
    expect(playMoveSound).toHaveBeenCalledOnce()
    expect(playMoveSound).toHaveBeenCalledWith(false)

    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(JSON.parse(localStorage.getItem('calicoChessGraphState')!).currentPositionId)
      .toBe(INITIAL_POSITION_ID)
    expect(playMoveSound).toHaveBeenCalledOnce()
  })

  it('plays the capture sound when navigating forward to a capture with the right arrow', () => {
    const targetPositionId = 'after-capture'
    renderWithProvider(<Chessboard />, {
      ...DEFAULT_STATE,
      positions: {
        ...DEFAULT_STATE.positions,
        [INITIAL_POSITION_ID]: {
          ...DEFAULT_STATE.positions[INITIAL_POSITION_ID],
          moves: [{ san: 'exd5', uci: 'e4d5', targetPositionId }]
        },
        [targetPositionId]: { id: targetPositionId, fen: INITIAL_POSITION_FEN, moves: [] }
      }
    })

    fireEvent.keyDown(window, { key: 'ArrowRight' })

    expect(playMoveSound).toHaveBeenCalledOnce()
    expect(playMoveSound).toHaveBeenCalledWith(true)
    expect(JSON.parse(localStorage.getItem('calicoChessGraphState')!).currentPositionId)
      .toBe(targetPositionId)
  })

  it('uses arrow keys to highlight and navigate through a selected move', () => {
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

    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    const firstChoice = screen.getByRole('button', { name: /First/ })
    const secondChoice = screen.getByRole('button', { name: /Second/ })
    expect(firstChoice).toHaveAttribute('aria-pressed', 'true')

    fireEvent.keyDown(window, { key: 'ArrowDown' })
    expect(secondChoice).toHaveAttribute('aria-pressed', 'true')
    fireEvent.keyDown(window, { key: 'ArrowLeft' })

    expect(JSON.parse(localStorage.getItem('calicoChessGraphState')!).currentPositionId)
      .toBe(secondSourceId)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('wraps the highlighted move and follows it forward with the right arrow', () => {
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

    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    expect(screen.getByRole('button', { name: /Second/ })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.keyDown(window, { key: 'ArrowRight' })

    expect(JSON.parse(localStorage.getItem('calicoChessGraphState')!).currentPositionId)
      .toBe(INITIAL_POSITION_ID)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('does not navigate when an arrow key includes a modifier', () => {
    renderWithProvider(<Chessboard />)

    fireEvent.keyDown(window, { key: 'ArrowRight', ctrlKey: true })

    expect(JSON.parse(localStorage.getItem('calicoChessGraphState')!).currentPositionId)
      .toBe(INITIAL_POSITION_ID)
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

  it('moves attempted pieces during study without changing the graph', () => {
    const onTrainingMove = vi.fn()
    const { container } = renderWithProvider(
      <Chessboard trainingMode onTrainingMove={onTrainingMove} />
    )

    fireEvent.click(screen.getByTestId('square-e2'))
    fireEvent.click(screen.getByTestId('square-e4'))

    expect(onTrainingMove).toHaveBeenCalledWith('e2e4')
    expect(screen.getByTestId('mock-board')).toHaveAttribute(
      'data-position',
      'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
    )
    expect(container.querySelector('.editing-mode-controls')).toBeInTheDocument()
    expect(screen.queryByTitle('Flip board')).not.toBeInTheDocument()
    expect(screen.queryByTitle('Back to previous position')).not.toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}').positions[INITIAL_POSITION_ID].moves)
      .toEqual([])
  })

  it('accepts dropped moves during study and displays the attempted position', () => {
    const onTrainingMove = vi.fn()
    renderWithProvider(<Chessboard trainingMode onTrainingMove={onTrainingMove} />)

    fireEvent.click(screen.getByTestId('mock-board'))

    expect(screen.getByTestId('mock-board')).toHaveAttribute('data-drop-accepted', 'true')
    expect(screen.getByTestId('mock-board')).toHaveAttribute(
      'data-position',
      'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
    )
    expect(onTrainingMove).toHaveBeenCalledWith('e2e4')
    expect(JSON.parse(localStorage.getItem('calicoChessGraphState')!).positions[INITIAL_POSITION_ID].moves)
      .toEqual([])
  })
})
