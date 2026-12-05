import { describe, it, expect } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { renderWithProvider } from '../test/testUtils'
import MoveExplorer from './MoveExplorer'
import {
  createInitialPosition,
  INITIAL_POSITION_ID,
  INITIAL_POSITION_FEN
} from '../utils/appState'

const afterE4 = 'after-e4'
const afterE4E5 = 'after-e4-e5'
const testTag = { id: 'tag-1', name: 'Openings', createdAt: '', updatedAt: '' }

function graphState(currentPositionId = afterE4) {
  return {
    currentPositionId,
    positions: {
      [INITIAL_POSITION_ID]: {
        ...createInitialPosition(),
        moves: [{ san: 'e4', uci: 'e2e4', targetPositionId: afterE4, isMainLine: true }]
      },
      [afterE4]: {
        id: afterE4,
        fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1',
        moves: [{ san: 'e5', uci: 'e7e5', targetPositionId: afterE4E5, isMainLine: true }]
      },
      [afterE4E5]: {
        id: afterE4E5,
        fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2',
        moves: [{ san: 'Nf3', uci: 'g1f3', targetPositionId: INITIAL_POSITION_ID }]
      }
    },
    tags: [testTag]
  }
}

describe('MoveExplorer', () => {
  it('renders the shared move graph and prevents infinite traversal on cycles', () => {
    renderWithProvider(<MoveExplorer />, graphState())

    expect(screen.getByRole('tab', { name: 'Move Tree' })).toBeInTheDocument()
    expect(screen.queryByText('Move Explorer')).not.toBeInTheDocument()
    expect(screen.getByText('1.')).toBeInTheDocument()
    expect(screen.getByText('e4')).toBeInTheDocument()
    expect(screen.getByText('e5')).toBeInTheDocument()
    expect(screen.getByText('Nf3')).toBeInTheDocument()
  })

  it('navigates through the move graph and switches views from the header', () => {
    const { container } = renderWithProvider(<MoveExplorer />, graphState(INITIAL_POSITION_ID))
    fireEvent.click(screen.getByText('e4'))
    expect(screen.getByText('e4')).toHaveClass('current-position')

    fireEvent.click(screen.getByRole('tab', { name: 'Details' }))
    expect(container.querySelector('.move-explorer-header [role="tablist"]')).toBeInTheDocument()
    expect(container.querySelector('.move-explorer-content [role="tablist"]')).not.toBeInTheDocument()
    expect(screen.getByText('Current Position')).toBeInTheDocument()
  })

  it('assigns tags to the current position', () => {
    renderWithProvider(<MoveExplorer />, {
      ...graphState(),
      positionTags: {}
    })
    fireEvent.click(screen.getByRole('tab', { name: 'Details' }))
    const tagButton = screen.getByRole('button', { name: 'Openings' })
    expect(tagButton).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(tagButton)
    expect(tagButton).toHaveAttribute('aria-pressed', 'true')
    expect(JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}').positionTags[afterE4]).toEqual(['tag-1'])

    fireEvent.click(tagButton)
    expect(tagButton).toHaveAttribute('aria-pressed', 'false')
    expect(JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}').positionTags[afterE4]).toEqual([])
  })

  it('switches to position details and displays its annotations', () => {
    renderWithProvider(<MoveExplorer />, {
      ...graphState(),
      positions: {
        ...graphState().positions,
        [afterE4]: {
          ...graphState().positions[afterE4],
          comment: 'A common opening move',
          evaluation: '+0.3'
        }
      }
    })

    fireEvent.click(screen.getByRole('tab', { name: 'Details' }))

    expect(screen.getByText('A common opening move')).toBeInTheDocument()
    expect(screen.getByText('Evaluation: +0.3')).toBeInTheDocument()
  })

  it('shows incoming and outgoing edges for the current position', () => {
    renderWithProvider(<MoveExplorer />, graphState())
    fireEvent.click(screen.getByRole('tab', { name: 'Connections' }))

    expect(screen.getByText('Moves into this position')).toBeInTheDocument()
    expect(screen.getByText('Moves out of this position')).toBeInTheDocument()
    expect(screen.getByText('e4')).toBeInTheDocument()
    expect(screen.getByText('e5')).toBeInTheDocument()
  })

  it('navigates to the source position from an incoming edge', () => {
    renderWithProvider(<MoveExplorer />, graphState())
    fireEvent.click(screen.getByRole('tab', { name: 'Connections' }))
    fireEvent.click(screen.getByRole('button', { name: 'From position' }))

    expect(JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}').currentPositionId)
      .toBe(INITIAL_POSITION_ID)
  })

  it('shows an empty graph message when no moves exist', () => {
    renderWithProvider(<MoveExplorer />, {
      positions: { [INITIAL_POSITION_ID]: createInitialPosition() },
      currentPositionId: INITIAL_POSITION_ID
    })
    expect(screen.getByText(/No moves yet/)).toBeInTheDocument()
  })

  it('resizes within the allowed dimensions', () => {
    const { container } = renderWithProvider(<MoveExplorer />)
    const explorer = container.querySelector('.move-explorer') as HTMLElement
    const resizeHandle = container.querySelector('.resize-handle') as HTMLElement

    fireEvent.mouseDown(resizeHandle, { clientX: 100, clientY: 100 })
    fireEvent.mouseMove(document, { clientX: -1000, clientY: -1000 })
    fireEvent.mouseUp(document)

    expect(parseInt(explorer.style.width)).toBe(280)
    expect(parseInt(explorer.style.height)).toBe(300)
  })

  it('uses the initial FEN for the starting node', () => {
    expect(createInitialPosition().fen).toBe(INITIAL_POSITION_FEN)
  })
})
