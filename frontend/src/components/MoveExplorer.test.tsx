import { describe, it, expect, vi } from 'vitest'
import { createEvent, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderWithProvider } from '../test/testUtils'
import MoveExplorer from './MoveExplorer'
import {
  DEFAULT_STATE,
  createInitialPosition,
  INITIAL_POSITION_ID,
  INITIAL_POSITION_FEN
} from '../utils/appState'
import type { PositionMove } from '../utils/appState'

const afterE4 = 'after-e4'
const afterE4E5 = 'after-e4-e5'
const testTag = { id: 'tag-1', name: 'Openings', createdAt: '', updatedAt: '' }

function graphState(currentPositionId = afterE4) {
  return {
    currentPositionId,
    positions: {
      [INITIAL_POSITION_ID]: {
        ...createInitialPosition(),
        moves: [{ san: 'e4', uci: 'e2e4', targetPositionId: afterE4 }]
      },
      [afterE4]: {
        id: afterE4,
        fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1',
        moves: [{ san: 'e5', uci: 'e7e5', targetPositionId: afterE4E5 }]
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
  it('logs tree render metrics when performance logging is enabled', () => {
    const consoleInfo = vi.spyOn(console, 'info').mockImplementation(() => {})
    window.history.replaceState(null, '', '/?calicoPerf=1')

    try {
      renderWithProvider(<MoveExplorer />, graphState())

      expect(consoleInfo).toHaveBeenCalledWith(
        '[CalicoChess performance] move-tree-render',
        expect.objectContaining({
          graphPositions: 3,
          renderedMoves: 3
        })
      )
    } finally {
      consoleInfo.mockRestore()
      window.history.replaceState(null, '', '/')
    }
  })

  it('fills available horizontal space without exposing a resize handle', () => {
    const { container } = renderWithProvider(<MoveExplorer />)
    const explorer = container.querySelector('.move-explorer') as HTMLElement

    expect(explorer.style.width).toBe('')
    expect(container.querySelector('.resize-handle')).not.toBeInTheDocument()
  })

  it('renders compact move sequences and stops when a line loops to an earlier position', () => {
    renderWithProvider(<MoveExplorer />, graphState())

    expect(screen.getByRole('tab', { name: 'Move Tree' })).toBeInTheDocument()
    expect(screen.queryByText('Move Explorer')).not.toBeInTheDocument()
    expect(screen.getByRole('tree', { name: 'Move variations' })).toBeInTheDocument()
    expect(screen.getAllByRole('treeitem')).toHaveLength(1)
    expect(screen.getByText('e4')).toBeInTheDocument()
    expect(screen.getByText('e5')).toBeInTheDocument()
    expect(screen.getByText('Nf3')).toBeInTheDocument()
    expect(screen.getByText('(cycle)')).toBeInTheDocument()
  })

  it('uses an orange underline for the selected tab in the Calico theme', () => {
    renderWithProvider(<MoveExplorer />, graphState())

    const moveTreeTab = screen.getByRole('tab', { name: 'Move Tree' })
    const detailsTab = screen.getByRole('tab', { name: 'Details' })
    expect(moveTreeTab).toHaveStyle({ borderBottomColor: '#b84a00' })

    fireEvent.click(detailsTab)

    expect(detailsTab).toHaveStyle({ borderBottomColor: '#b84a00' })
  })

  it('keeps the automatic first-move preference out of the Move Tree header', () => {
    renderWithProvider(<MoveExplorer />, graphState())

    expect(screen.queryByRole('checkbox', {
      name: 'Choose first move automatically'
    })).not.toBeInTheDocument()
  })

  it('navigates to a position by FEN while ignoring move counters', () => {
    renderWithProvider(<MoveExplorer />, graphState(INITIAL_POSITION_ID))
    const fenTrigger = screen.getByRole('button', { name: /Current position FEN:/ })
    expect(fenTrigger).toHaveTextContent(
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
    )
    expect(fenTrigger.closest('.move-tree-header')).toBeInTheDocument()
    expect(fenTrigger.closest('.move-explorer-header')).not.toBeInTheDocument()
    fireEvent.click(fenTrigger)
    const fenInput = screen.getByRole('textbox', { name: 'FEN' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(fenInput).toHaveFocus()
    expect(fenInput).toHaveProperty('selectionStart', 0)
    expect(fenInput).toHaveProperty('selectionEnd', (fenInput as HTMLInputElement).value.length)
    expect(fenInput).toHaveValue(
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
    )
    fireEvent.change(fenInput, {
      target: {
        value: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 12 9'
      }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Go to position' }))

    expect(JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}').currentPositionId)
      .toBe(afterE4)
    expect(screen.getByRole('button', { name: /Current position FEN:/ }))
      .toHaveTextContent('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1')
  })

  it('reports invalid and unmatched FEN searches without changing the current position', () => {
    renderWithProvider(<MoveExplorer />, graphState(INITIAL_POSITION_ID))
    fireEvent.click(screen.getByRole('button', { name: /Current position FEN:/ }))
    const fenInput = screen.getByRole('textbox', { name: 'FEN' })

    fireEvent.change(fenInput, { target: { value: 'not a FEN' } })
    fireEvent.click(screen.getByRole('button', { name: 'Go to position' }))
    expect(screen.getByRole('status')).toHaveTextContent('Enter a FEN with at least four fields.')

    fireEvent.change(fenInput, {
      target: { value: '8/8/8/8/8/8/8/8 w - - 0 1' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Go to position' }))
    expect(screen.getByRole('status')).toHaveTextContent('No position in the move tree matches that FEN.')
    expect(JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}').currentPositionId)
      .toBe(INITIAL_POSITION_ID)

    fireEvent.keyDown(fenInput, { key: 'Escape' })
    expect(screen.queryByRole('textbox', { name: 'FEN' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Current position FEN:/ }))
      .toHaveTextContent('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')
  })

  it('previews position comments and opens the destination position details', () => {
    const state = graphState(INITIAL_POSITION_ID)
    state.positions[afterE4].comment = 'A useful note'
    renderWithProvider(<MoveExplorer />, state)

    const commentButton = screen.getByRole('button', { name: 'View comment for position after e4' })
    expect(commentButton).toHaveAttribute('title', 'A useful note')
    expect(screen.queryByRole('button', { name: 'View comment for position after e5' }))
      .not.toBeInTheDocument()

    fireEvent.click(commentButton)

    expect(screen.getByRole('tab', { name: 'Details' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('A useful note')).toBeInTheDocument()
  })

  it('combines move and position comments into one clearly scoped Move Tree indicator', () => {
    const state = graphState(INITIAL_POSITION_ID)
    state.positions[INITIAL_POSITION_ID].moves[0].comment = 'Opening move note'
    state.positions[afterE4].comment = 'Resulting position note'
    renderWithProvider(<MoveExplorer />, state)

    const commentButton = screen.getByRole('button', {
      name: 'View comments for move e4 and position after e4'
    })
    expect(commentButton).toHaveAttribute(
      'title',
      'Move comment: Opening move note\nPosition comment: Resulting position note'
    )
    expect(screen.queryByRole('button', { name: 'Edit comment for move e4' }))
      .not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'View comment for position after e4' }))
      .not.toBeInTheDocument()

    fireEvent.click(commentButton)

    expect(screen.getByRole('tab', { name: 'Details' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('Resulting position note')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit comment for move e4' }))
      .toHaveAttribute('title', 'Opening move note')
  })

  it('links transpositions to the existing occurrence instead of duplicating continuations', () => {
    const state = graphState(INITIAL_POSITION_ID)
    state.positions[INITIAL_POSITION_ID].moves = [
      { san: 'e4', uci: 'e2e4', targetPositionId: afterE4 },
      { san: 'd4', uci: 'd2d4', targetPositionId: afterE4E5 }
    ]

    renderWithProvider(<MoveExplorer />, state)

    expect(screen.getAllByRole('button', { name: /Move Nf3/ })).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Jump to existing position after d4' }))

    expect(JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}').currentPositionId)
      .toBe(afterE4E5)
  })

  it('persists collapsed alternate continuations by position across reloads', async () => {
    const state = graphState(INITIAL_POSITION_ID)
    state.positions[afterE4].moves = [
      { san: 'e5', uci: 'e7e5', targetPositionId: afterE4E5 },
      { san: 'c5', uci: 'c7c5', targetPositionId: afterE4E5 }
    ]

    const explorer = renderWithProvider(<MoveExplorer />, state)

    const collapseButton = screen.getByRole('button', { name: 'Collapse variations after e4' })
    const e5Move = screen.getByRole('button', { name: /Move e5/ })
    const c5Move = screen.getByRole('button', { name: /Move c5/ })
    expect(e5Move).not.toHaveClass('main-line')
    expect(c5Move).not.toHaveClass('variation')
    fireEvent.click(collapseButton)

    expect(screen.queryByRole('button', { name: /Move e5/ })).not.toBeInTheDocument()
    await waitFor(() => {
      expect(JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}').collapsedMoveTreeNodes)
        .toEqual([afterE4])
    })

    explorer.unmount()
    renderWithProvider(<MoveExplorer />)
    expect(screen.queryByRole('button', { name: /Move e5/ })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Expand variations after e4' }))
    expect(screen.getByRole('button', { name: /Move e5/ })).toBeInTheDocument()
    await waitFor(() => {
      expect(JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}').collapsedMoveTreeNodes)
        .toEqual([])
    })
  })

  it('expands collapsed branches leading to a navigated position', () => {
    const state = { ...graphState(), collapsedMoveTreeNodes: [afterE4, afterE4E5] }
    state.positions[afterE4].moves.push({
      san: 'c5',
      uci: 'c7c5',
      targetPositionId: afterE4E5
    })
    state.positions[afterE4E5].moves.push({
      san: 'Bc4',
      uci: 'f1c4',
      targetPositionId: afterE4
    })

    renderWithProvider(<MoveExplorer />, state)
    fireEvent.click(screen.getByRole('tab', { name: 'Details' }))
    fireEvent.click(screen.getByRole('button', { name: 'e5' }))

    expect(JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}').collapsedMoveTreeNodes)
      .toEqual([])

    fireEvent.click(screen.getByRole('tab', { name: 'Move Tree' }))
    expect(screen.getByRole('button', { name: /Move e5/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Move c5/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Move Nf3/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Move Bc4/ })).toBeInTheDocument()
  })

  it('collapses branches outside the current position path', async () => {
    const state = graphState(afterE4)
    state.positions[afterE4].moves.push({
      san: 'c5',
      uci: 'c7c5',
      targetPositionId: afterE4E5
    })
    state.positions[afterE4E5].moves.push({
      san: 'd4',
      uci: 'd2d4',
      targetPositionId: afterE4
    })

    renderWithProvider(<MoveExplorer />, state)
    const collapseOtherBranches = screen.getByRole('button', { name: 'Collapse other branches' })
    expect(collapseOtherBranches.closest('.move-tree-header')).toBeInTheDocument()
    expect(collapseOtherBranches).toHaveStyle({ color: '#b84a00' })
    fireEvent.click(collapseOtherBranches)

    expect(screen.getByRole('button', { name: /Move e5/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Move c5/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Expand variations after e5' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Move Nf3/ })).not.toBeInTheDocument()
    await waitFor(() => {
      expect(JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}').collapsedMoveTreeNodes)
        .toEqual([afterE4E5])
    })
  })

  it('shows enabled tags after moves to tagged positions in the Move Tree', () => {
    renderWithProvider(<MoveExplorer />, {
      ...graphState(INITIAL_POSITION_ID),
      tags: [
        { ...testTag, showInMoveTree: true },
        { id: 'tag-hidden', name: 'Hidden tag', createdAt: '', updatedAt: '', showInMoveTree: false }
      ],
      positionTags: { [afterE4]: [testTag.id, 'tag-hidden'] }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Navigate to position tagged Openings' }))
    expect(screen.queryByRole('button', { name: /Hidden tag/ })).not.toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}').currentPositionId)
      .toBe(afterE4)
  })

  it('keeps move tag text readable in the Silver Tabby theme', () => {
    renderWithProvider(<MoveExplorer />, {
      ...graphState(INITIAL_POSITION_ID),
      preferences: { ...DEFAULT_STATE.preferences, theme: 'gray' },
      moveTags: { [INITIAL_POSITION_ID]: { 'e2e4': [testTag.id] } }
    })

    fireEvent.click(screen.getByRole('tab', { name: 'Details' }))

    expect(screen.getByRole('button', { name: 'Remove tag Openings from move e4' }))
      .toHaveStyle({ color: '#ffffff' })
  })

  it('edits move tags by right-clicking moves in the tree and Details', async () => {
    const state = graphState(INITIAL_POSITION_ID)
    state.positions[INITIAL_POSITION_ID].moves.push({
      san: 'd4',
      uci: 'd2d4',
      targetPositionId: afterE4E5
    })
    renderWithProvider(<MoveExplorer />, {
      ...state,
      tags: [{ ...testTag, showInMoveTree: true }]
    })

    fireEvent.contextMenu(screen.getByRole('button', {
      name: 'Move e4; position after e4, Black to move'
    }))
    expect(screen.getByRole('dialog')).toHaveAccessibleName('Edit move e4 tags')
    fireEvent.click(screen.getByRole('button', { name: 'Openings' }))

    expect(JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}').moveTags[INITIAL_POSITION_ID])
      .toEqual({ 'e2e4': ['tag-1'] })
    expect(screen.getByTitle('Move tagged Openings')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))

    fireEvent.click(screen.getByRole('tab', { name: 'Details' }))
    const detailMoveTag = screen.getByText('Openings')
    expect(detailMoveTag.closest('.edge-move-group'))
      .toContainElement(screen.getByRole('button', { name: 'e4' }))
    fireEvent.contextMenu(screen.getByRole('button', { name: 'e4' }))
    expect(screen.getByRole('button', { name: 'Openings' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))

    fireEvent.click(screen.getByRole('button', { name: 'e4' }))
    fireEvent.contextMenu(screen.getByRole('button', { name: 'e4' }))
    expect(screen.getByRole('button', { name: 'Openings' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))

    fireEvent.contextMenu(screen.getByRole('button', { name: 'Remove tag Openings from move e4' }))
    expect(screen.getByRole('dialog')).toHaveAccessibleName('Remove tag from move e4?')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}').moveTags[INITIAL_POSITION_ID]['e2e4'])
      .toEqual(['tag-1'])

    fireEvent.contextMenu(screen.getByRole('button', { name: 'Remove tag Openings from move e4' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove tag' }))
    await waitFor(() => {
      expect(JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}').moveTags[INITIAL_POSITION_ID]['e2e4'])
        .toEqual([])
    })
    expect(screen.queryByRole('button', { name: 'Remove tag Openings from move e4' })).not.toBeInTheDocument()
  })

  it('migrates a move tag through shared and exclusive positions', async () => {
    const state = graphState(INITIAL_POSITION_ID)
    const exclusiveBranch = 'exclusive-branch'
    const untaggedPosition = 'untagged-position'
    state.positions[afterE4].moves.push({
      san: 'Nf3',
      uci: 'g1f3',
      targetPositionId: exclusiveBranch
    })
    const positions = {
      ...state.positions,
      [exclusiveBranch]: {
        id: exclusiveBranch,
        fen: 'rnbqkbnr/pppppppp/8/8/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 1',
        moves: [
          { san: 'loop', uci: 'a7a6', targetPositionId: afterE4 },
          { san: 'h6', uci: 'h7h6', targetPositionId: untaggedPosition }
        ]
      },
      [untaggedPosition]: {
        id: untaggedPosition,
        fen: 'rnbqkbnr/ppppppp1/7p/8/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 2',
        moves: []
      }
    }
    state.positions[INITIAL_POSITION_ID].moves.push({
      san: 'd4',
      uci: 'd2d4',
      targetPositionId: afterE4E5
    })
    const destinationTag = { ...testTag, id: 'tag-2', name: 'Endgames' }
    renderWithProvider(<MoveExplorer />, {
      ...state,
      positions,
      tags: [testTag, destinationTag],
      positionTags: {
        [afterE4]: [testTag.id, destinationTag.id],
        [afterE4E5]: [testTag.id],
        [exclusiveBranch]: [testTag.id]
      },
      moveTags: {
        [afterE4]: { 'e7e5': [testTag.id] },
        [afterE4E5]: { 'g1f3': [testTag.id] },
        [exclusiveBranch]: { 'a7a6': [testTag.id] }
      }
    })

    fireEvent.contextMenu(screen.getByRole('button', {
      name: 'Move e4; position after e4, Black to move'
    }))
    fireEvent.click(screen.getByRole('button', { name: 'Update subtree tags' }))
    expect(screen.getByRole('dialog', { name: 'Update subtree tags' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Tag to update' })).toHaveValue(testTag.id)
    expect(screen.getByRole('combobox', { name: 'Replacement tag' })).toHaveValue(destinationTag.id)
    fireEvent.click(screen.getByRole('button', { name: 'Apply update' }))

    await waitFor(() => {
      const savedState = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
      expect(savedState.moveTags[INITIAL_POSITION_ID]?.['e2e4'] || []).toEqual([])
      expect(savedState.positionTags[afterE4]).toEqual([destinationTag.id])
      expect(savedState.moveTags[afterE4]['e7e5']).toEqual([destinationTag.id])
      expect(savedState.positionTags[exclusiveBranch]).toEqual([destinationTag.id])
      expect(savedState.moveTags[exclusiveBranch]['a7a6']).toEqual([destinationTag.id])
      expect(savedState.positionTags[afterE4E5]).toEqual([destinationTag.id])
      expect(savedState.moveTags[afterE4E5]['g1f3']).toEqual([destinationTag.id])
    })
  })

  it('includes tags from shared descendants in the Nf6 subtree update dialog', async () => {
    const state = graphState(INITIAL_POSITION_ID)
    const afterNf3 = 'after-nf3'
    const afterD6 = 'after-d6'
    const afterC3 = 'after-c3'
    const afterNf6 = 'after-nf6'
    const afterBe2 = 'after-be2'
    const positions = {
      ...state.positions,
      [afterE4E5]: {
        ...state.positions[afterE4E5],
        moves: [{ san: 'Nf3', uci: 'g1f3', targetPositionId: afterNf3 }]
      },
      [afterNf3]: {
        id: afterNf3,
        fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2',
        moves: [{ san: 'd6', uci: 'd7d6', targetPositionId: afterD6 }]
      },
      [afterD6]: {
        id: afterD6,
        fen: 'rnbqkbnr/ppp2ppp/3p4/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 3',
        moves: [{ san: 'c3', uci: 'c2c3', targetPositionId: afterC3 }]
      },
      [afterC3]: {
        id: afterC3,
        fen: 'rnbqkbnr/ppp2ppp/3p4/4p3/4P3/2P2N2/PP1P1PPP/RNBQKB1R b KQkq - 0 3',
        moves: [{ san: 'Nf6', uci: 'g8f6', targetPositionId: afterNf6 }]
      },
      [afterNf6]: {
        id: afterNf6,
        fen: 'rnbqkb1r/ppp2ppp/3p1n2/4p3/4P3/2P2N2/PP1P1PPP/RNBQKB1R w KQkq - 1 4',
        moves: [{ san: 'Be2', uci: 'f1e2', targetPositionId: afterBe2 }]
      },
      [afterBe2]: {
        id: afterBe2,
        fen: 'rnbqkb1r/ppp2ppp/3p1n2/4p3/4P3/2P2N2/PP1PBPPP/RNBQK2R b KQkq - 2 4',
        moves: []
      }
    }
    state.positions[INITIAL_POSITION_ID].moves.push({
      san: 'd4',
      uci: 'd2d4',
      targetPositionId: afterNf6
    })
    const destinationTag = { ...testTag, id: 'tag-2', name: 'Endgames' }
    renderWithProvider(<MoveExplorer />, {
      ...state,
      positions,
      tags: [testTag, destinationTag],
      positionTags: { [afterNf6]: [testTag.id] },
      moveTags: { [afterNf6]: { 'f1e2': [testTag.id] } }
    })

    fireEvent.contextMenu(screen.getByRole('button', {
      name: 'Move Nf6; position after Nf6, White to move'
    }))
    fireEvent.click(screen.getByRole('button', { name: 'Update subtree tags' }))
    const updateDialog = screen.getByRole('dialog', { name: 'Update subtree tags' })
    expect(within(updateDialog).getByRole('combobox', { name: 'Tag to update' }))
      .toHaveValue(testTag.id)
    expect(within(updateDialog).getByRole('combobox', { name: 'Replacement tag' }))
      .toHaveValue(destinationTag.id)
    fireEvent.click(within(updateDialog).getByRole('button', { name: 'Apply update' }))

    await waitFor(() => {
      const savedState = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
      expect(savedState.positionTags[afterNf6]).toEqual([destinationTag.id])
      expect(savedState.moveTags[afterNf6]['f1e2']).toEqual([destinationTag.id])
    })
  })

  it('offers subtree tag actions for an untagged move leading to White to move', () => {
    const destinationTag = { ...testTag, id: 'tag-2', name: 'Endgames' }
    renderWithProvider(<MoveExplorer />, {
      ...graphState(INITIAL_POSITION_ID),
      tags: [testTag, destinationTag],
      positionTags: { [afterE4E5]: [testTag.id] }
    })

    fireEvent.contextMenu(screen.getByRole('button', {
      name: 'Move e5; position after e5, White to move'
    }))
    expect(screen.getAllByRole('button', { name: 'Update subtree tags' })).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Update subtree tags' }))
    expect(screen.getByRole('combobox', { name: 'Tag to update' })).toHaveValue(testTag.id)
    expect(screen.getByRole('combobox', { name: 'Replacement tag' })).toHaveValue(destinationTag.id)
  })

  it('deletes a tag through untagged moves including shared positions', async () => {
    const state = graphState(INITIAL_POSITION_ID)
    const exclusiveBranch = 'exclusive-branch'
    state.positions[afterE4].moves.push({
      san: 'Nf3',
      uci: 'g1f3',
      targetPositionId: exclusiveBranch
    })
    const positions = {
      ...state.positions,
      [exclusiveBranch]: {
        id: exclusiveBranch,
        fen: 'rnbqkbnr/pppppppp/8/8/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 1',
        moves: [{ san: 'loop', uci: 'a7a6', targetPositionId: afterE4 }]
      }
    }
    state.positions[INITIAL_POSITION_ID].moves.push({
      san: 'd4',
      uci: 'd2d4',
      targetPositionId: afterE4E5
    })
    renderWithProvider(<MoveExplorer />, {
      ...state,
      positions,
      tags: [testTag],
      positionTags: {
        [afterE4]: [testTag.id],
        [afterE4E5]: [testTag.id],
        [exclusiveBranch]: [testTag.id]
      },
      moveTags: {
        [afterE4]: { 'e7e5': [testTag.id] },
        [afterE4E5]: { 'g1f3': [testTag.id] },
        [exclusiveBranch]: { 'a7a6': [testTag.id] }
      }
    })

    fireEvent.contextMenu(screen.getByRole('button', {
      name: 'Move e4; position after e4, Black to move'
    }))
    fireEvent.click(screen.getByRole('button', { name: 'Update subtree tags' }))
    fireEvent.change(screen.getByRole('combobox', { name: 'Action' }), {
      target: { value: 'delete' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Apply update' }))
    const confirmation = screen.getByRole('alertdialog')
    expect(confirmation).toHaveTextContent('including shared positions that may appear elsewhere.')
    fireEvent.click(within(confirmation).getByRole('button', {
      name: 'Delete tag from subtree'
    }))

    await waitFor(() => {
      const savedState = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
      expect(savedState.moveTags[INITIAL_POSITION_ID]?.['e2e4'] || []).toEqual([])
      expect(savedState.positionTags[afterE4]).toEqual([])
      expect(savedState.moveTags[afterE4]['e7e5']).toEqual([])
      expect(savedState.positionTags[exclusiveBranch]).toEqual([])
      expect(savedState.moveTags[exclusiveBranch]['a7a6']).toEqual([])
      expect(savedState.positionTags[afterE4E5]).toEqual([])
      expect(savedState.moveTags[afterE4E5]['g1f3']).toEqual([])
    })
  })

  it('opens the move-tag removal dialog from the move tree and removes only after confirmation', async () => {
    renderWithProvider(<MoveExplorer />, {
      ...graphState(INITIAL_POSITION_ID),
      tags: [{ ...testTag, showInMoveTree: true }],
      moveTags: { [INITIAL_POSITION_ID]: { 'e2e4': [testTag.id] } }
    })

    fireEvent.contextMenu(screen.getByRole('button', { name: 'Remove tag Openings from move e4' }))
    expect(screen.getByRole('dialog')).toHaveAccessibleName('Remove tag from move e4?')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}').moveTags[INITIAL_POSITION_ID]['e2e4'])
      .toEqual(['tag-1'])

    fireEvent.contextMenu(screen.getByRole('button', { name: 'Remove tag Openings from move e4' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove tag' }))
    await waitFor(() => {
      expect(JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}').moveTags[INITIAL_POSITION_ID]['e2e4'])
        .toEqual([])
    })
  })

  it('deletes the position after a right-clicked move only after confirmation', async () => {
    renderWithProvider(<MoveExplorer />, graphState())

    fireEvent.contextMenu(screen.getByRole('button', {
      name: 'Move e4; position after e4, Black to move'
    }))
    const tagEditor = screen.getByRole('dialog', { name: 'Edit move e4 tags' })
    fireEvent.click(within(tagEditor).getByRole('button', { name: 'Delete position' }))
    expect(screen.getByRole('alertdialog')).toHaveTextContent(
      'This will delete 2 positions in total, including any positions orphaned by the deletion.'
    )
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel' }))
    expect(Object.keys(JSON.parse(
      localStorage.getItem('calicoChessGraphState') || '{}'
    ).positions)).toHaveLength(3)
    expect(screen.getByRole('dialog', { name: 'Edit move e4 tags' })).toBeInTheDocument()

    fireEvent.click(within(tagEditor).getByRole('button', { name: 'Delete position' }))
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole(
        'button',
        { name: 'Delete position' }
    ))
    await waitFor(() => {
      const savedState = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
      expect(Object.keys(savedState.positions)).toEqual([INITIAL_POSITION_ID])
      expect(savedState.positions[INITIAL_POSITION_ID].moves).toEqual([])
      expect(savedState.currentPositionId).toBe(INITIAL_POSITION_ID)
    })
    expect(screen.queryByRole('dialog', { name: 'Edit move e4 tags' })).not.toBeInTheDocument()
  })

  it('marks tagged moves even when their tag names are hidden from the Move Tree', () => {
    const state = graphState(INITIAL_POSITION_ID)
    state.positions[INITIAL_POSITION_ID].moves.push({
      san: 'd4',
      uci: 'd2d4',
      targetPositionId: afterE4E5
    })
    renderWithProvider(<MoveExplorer />, {
      ...state,
      tags: [
        { ...testTag, showInMoveTree: false },
        { id: 'tag-2', name: 'Endgames', createdAt: '', updatedAt: '', showInMoveTree: false }
      ],
      moveTags: {
        [INITIAL_POSITION_ID]: {
          'e2e4': [testTag.id],
          'd2d4': [testTag.id, 'tag-2']
        }
      }
    })

    const e4TagIcon = screen.getByRole('button', { name: 'Edit tags for move e4' })
    expect(e4TagIcon).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit tags for move d4' }))
      .toHaveAttribute('title', 'Tags: Openings, Endgames')
    expect(screen.queryByRole('button', { name: 'Remove tag Openings from move e4' }))
      .not.toBeInTheDocument()

    fireEvent.click(e4TagIcon)
    expect(screen.getByRole('dialog')).toHaveAccessibleName('Edit move e4 tags')
    expect(screen.getByRole('button', { name: 'Openings' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('shows a comment bubble for annotated moves in the Move Tree', () => {
    const state = graphState(INITIAL_POSITION_ID)
    state.positions[INITIAL_POSITION_ID].moves[0].comment = 'A strong opening move'

    renderWithProvider(<MoveExplorer />, state)

    expect(screen.queryByText('{A strong opening move}')).not.toBeInTheDocument()
    const commentBubble = screen.getByRole('button', { name: 'Edit comment for move e4' })
    expect(commentBubble).toHaveAttribute('title', 'A strong opening move')
    fireEvent.click(commentBubble)
    expect(screen.getByRole('textbox', { name: 'Comment for move e4' }))
      .toHaveValue('A strong opening move')
  })

  it('adds, edits, and clears a move comment from the move context menu', async () => {
    renderWithProvider(<MoveExplorer />, graphState(INITIAL_POSITION_ID))

    const e4Move = screen.getByRole('button', {
      name: 'Move e4; position after e4, Black to move'
    })
    fireEvent.contextMenu(e4Move)
    const commentInput = screen.getByRole('textbox', { name: 'Comment for move e4' })
    const saveCommentButton = screen.getByRole('button', { name: 'Save comment' })
    expect(saveCommentButton).toBeDisabled()
    fireEvent.change(commentInput, { target: { value: '  A strong move  ' } })
    expect(saveCommentButton).toBeEnabled()
    fireEvent.click(saveCommentButton)
    expect(saveCommentButton).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))

    expect(screen.queryByText('{A strong move}')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit comment for move e4' }))
      .toHaveAttribute('title', 'A strong move')
    await waitFor(() => {
      const savedState = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
      expect(savedState.positions[INITIAL_POSITION_ID].moves[0].comment).toBe('A strong move')
    })

    fireEvent.contextMenu(e4Move)
    const editCommentInput = screen.getByRole('textbox', { name: 'Comment for move e4' })
    const editSaveCommentButton = screen.getByRole('button', { name: 'Save comment' })
    expect(editSaveCommentButton).toBeDisabled()
    fireEvent.change(editCommentInput, {
      target: { value: 'Updated move note' }
    })
    expect(editSaveCommentButton).toBeEnabled()
    fireEvent.click(editSaveCommentButton)
    expect(editSaveCommentButton).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))

    expect(screen.queryByText('{Updated move note}')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit comment for move e4' }))
      .toHaveAttribute('title', 'Updated move note')
    await waitFor(() => {
      const savedState = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
      expect(savedState.positions[INITIAL_POSITION_ID].moves[0].comment).toBe('Updated move note')
    })

    fireEvent.contextMenu(e4Move)
    fireEvent.change(screen.getByRole('textbox', { name: 'Comment for move e4' }), {
      target: { value: '' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save comment' }))
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.queryByText('{Updated move note}')).not.toBeInTheDocument()
    await waitFor(() => {
      const savedState = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
      expect(savedState.positions[INITIAL_POSITION_ID].moves[0]).not.toHaveProperty('comment')
    })
  })

  it('navigates by selecting a position and switches views from the header', () => {
    const { container } = renderWithProvider(<MoveExplorer />, graphState(INITIAL_POSITION_ID))
    fireEvent.click(screen.getByRole('button', { name: 'Move e4; position after e4, Black to move' }))
    expect(screen.getByRole('button', { name: 'Move e4; position after e4, Black to move' }))
      .toHaveClass('current-position')

    fireEvent.click(screen.getByRole('tab', { name: 'Details' }))
    expect(container.querySelector('.move-explorer-header [role="tablist"]')).toBeInTheDocument()
    expect(container.querySelector('.move-explorer-content [role="tablist"]')).not.toBeInTheDocument()
    expect(screen.getByText('Current Position')).toBeInTheDocument()
  })

  it('navigates visible Move Tree moves with the up and down arrow keys without scrolling', () => {
    const state = graphState()
    const afterE4D6 = 'after-e4-d6'
    state.positions[afterE4].moves.push({
      san: 'd6',
      uci: 'd7d6',
      targetPositionId: afterE4D6
    })
    Object.assign(state.positions, {
      [afterE4D6]: {
        id: afterE4D6,
        fen: 'rnbqkbnr/ppp1pppp/3p4/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
        moves: []
      }
    })
    renderWithProvider(<MoveExplorer />, state)
    const e4Move = screen.getByRole('button', { name: 'Move e4; position after e4, Black to move' })
    const e5Move = screen.getByRole('button', { name: 'Move e5; position after e5, White to move' })
    const d6Move = screen.getByRole('button', { name: 'Move d6; position after d6, White to move' })
    const nf3Move = screen.getByRole('button', {
      name: 'Move Nf3; returns to an earlier position, White to move'
    })

    e4Move.focus()
    const downEvent = createEvent.keyDown(e4Move, { key: 'ArrowDown' })
    fireEvent(e4Move, downEvent)
    expect(downEvent.defaultPrevented).toBe(true)
    expect(e5Move).toHaveFocus()
    expect(e5Move).toHaveClass('current-position')

    fireEvent.keyDown(e5Move, { key: 'ArrowDown' })
    expect(d6Move).toHaveFocus()
    expect(d6Move).toHaveClass('current-position')

    const boundaryEvent = createEvent.keyDown(d6Move, { key: 'ArrowDown' })
    fireEvent(d6Move, boundaryEvent)
    expect(boundaryEvent.defaultPrevented).toBe(true)
    expect(d6Move).toHaveFocus()

    const upEvent = createEvent.keyDown(d6Move, { key: 'ArrowUp' })
    fireEvent(d6Move, upEvent)
    expect(upEvent.defaultPrevented).toBe(true)
    expect(e5Move).toHaveFocus()
    expect(e5Move).toHaveClass('current-position')

    const parentEvent = createEvent.keyDown(e5Move, { key: 'ArrowUp' })
    fireEvent(e5Move, parentEvent)
    expect(parentEvent.defaultPrevented).toBe(true)
    expect(e4Move).toHaveFocus()
    expect(e4Move).toHaveClass('current-position')

    nf3Move.focus()
    const continuationEvent = createEvent.keyDown(nf3Move, { key: 'ArrowDown' })
    fireEvent(nf3Move, continuationEvent)
    expect(continuationEvent.defaultPrevented).toBe(true)
    expect(d6Move).toHaveFocus()
    expect(d6Move).toHaveClass('current-position')
  })

  it('scrolls the move tree container to show the current move', () => {
    const { container } = renderWithProvider(<MoveExplorer />, graphState(INITIAL_POSITION_ID))
    const moveTreeScroll = container.querySelector('.pgn-tree-scroll') as HTMLDivElement
    const currentMove = screen.getByRole('button', { name: 'Move e4; position after e4, Black to move' })
    const scrollTo = vi.fn()
    Object.defineProperty(moveTreeScroll, 'scrollTo', { value: scrollTo })
    Object.defineProperty(moveTreeScroll, 'clientHeight', { value: 100 })
    Object.defineProperty(moveTreeScroll, 'scrollHeight', { value: 500 })
    Object.defineProperty(moveTreeScroll, 'scrollTop', { value: 20, writable: true })
    vi.spyOn(moveTreeScroll, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 100, 200, 100))
    vi.spyOn(currentMove, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 180, 50, 20))

    fireEvent.click(currentMove)

    expect(scrollTo).toHaveBeenCalledWith({ top: 60, behavior: 'smooth' })
  })

  it('shows only assigned tags and edits them in a multi-select dialog', () => {
    renderWithProvider(<MoveExplorer />, {
      ...graphState(),
      tags: [
        testTag,
        { id: 'tag-2', name: 'Endgames', createdAt: '', updatedAt: '' }
      ],
      positionTags: { [afterE4]: ['tag-1'] }
    })
    fireEvent.click(screen.getByRole('tab', { name: 'Details' }))
    expect(screen.getByText('Openings')).toBeInTheDocument()
    expect(screen.queryByText('Endgames')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Edit tags' }))

    const openingsOption = screen.getByRole('button', { name: 'Openings' })
    const endgamesOption = screen.getByRole('button', { name: 'Endgames' })
    expect(openingsOption).toHaveAttribute('aria-pressed', 'true')
    expect(endgamesOption).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(endgamesOption)
    expect(endgamesOption).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))

    expect(JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}').positionTags[afterE4])
      .toEqual(['tag-1', 'tag-2'])

    expect(screen.getByText('Endgames')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('applies tag changes immediately and keeps them when the editor is closed', () => {
    renderWithProvider(<MoveExplorer />, {
      ...graphState(),
      tags: [
        testTag,
        { id: 'tag-2', name: 'Endgames', createdAt: '', updatedAt: '' }
      ],
      positionTags: { [afterE4]: ['tag-1'] }
    })
    fireEvent.click(screen.getByRole('tab', { name: 'Details' }))
    fireEvent.click(screen.getByRole('button', { name: 'Edit tags' }))
    fireEvent.click(screen.getByRole('button', { name: 'Openings' }))
    fireEvent.click(screen.getByRole('button', { name: 'Endgames' }))
    expect(JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}').positionTags[afterE4])
      .toEqual(['tag-2'])
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))

    expect(JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}').positionTags[afterE4])
      .toEqual(['tag-2'])
    expect(screen.queryByText('Openings')).not.toBeInTheDocument()
    expect(screen.getByText('Endgames')).toBeInTheDocument()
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
    expect(screen.getByText('Manual evaluation: +0.3')).toBeInTheDocument()
  })

  it('edits a manual evaluation and displays a separately propagated score', async () => {
    const initialGraph = graphState()
    renderWithProvider(<MoveExplorer />, {
      ...initialGraph,
      positions: {
        ...initialGraph.positions,
        [afterE4]: {
          ...initialGraph.positions[afterE4],
          evaluation: '0.2'
        },
        [afterE4E5]: {
          ...initialGraph.positions[afterE4E5],
          evaluation: '0.6'
        }
      }
    })

    fireEvent.click(screen.getByRole('tab', { name: 'Details' }))
    expect(screen.getByText('Manual evaluation: +0.2')).toBeInTheDocument()
    expect(screen.getByText('Calculated evaluation: +0.6')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Edit manual evaluation' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Manual evaluation (pawns)' }), {
      target: { value: '-0.4' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save evaluation' }))

    expect(screen.getByText('Manual evaluation: -0.4')).toBeInTheDocument()
    await waitFor(() => {
      const savedState = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
      expect(savedState.positions[afterE4].evaluation).toBe('-0.4')
    })

    fireEvent.click(screen.getByRole('button', { name: 'View source position' }))
    expect(screen.getByText(initialGraph.positions[afterE4E5].fen)).toBeInTheDocument()
  })

  it('confirms the total deletion count, cancels safely, and removes orphaned positions and moves', async () => {
    const afterD4 = 'after-d4'
    const initialGraph = graphState()
    const positions = {
      ...initialGraph.positions,
      [afterD4]: {
        id: afterD4,
        fen: 'rnbqkbnr/pppppppp/8/8/3p4/8/PPPPPPPP/RNBQKBNR w KQkq d6 0 2',
        moves: [{ san: 'e4', uci: 'e2e4', targetPositionId: afterE4 }]
      }
    }
    positions[INITIAL_POSITION_ID].moves.push({
      san: 'd4',
      uci: 'd2d4',
      targetPositionId: afterD4
    })
    renderWithProvider(<MoveExplorer />, {
      ...initialGraph,
      positions,
      positionTags: {
        [afterE4]: [testTag.id],
        [afterE4E5]: [testTag.id]
      },
      moveTags: {
        [INITIAL_POSITION_ID]: { 'e2e4': [testTag.id] },
        [afterE4]: { 'e7e5': [testTag.id] },
        [afterD4]: { 'e2e4': [testTag.id] }
      },
      reviewSchedule: {
        [afterE4]: {
          repetitions: 1,
          intervalDays: 1,
          easeFactor: 2.5,
          dueAt: '',
          attempts: 1,
          successes: 1,
          failures: 0,
          lastReviewedAt: ''
        },
        [afterE4E5]: {
          repetitions: 1,
          intervalDays: 1,
          easeFactor: 2.5,
          dueAt: '',
          attempts: 1,
          successes: 1,
          failures: 0,
          lastReviewedAt: ''
        }
      },
      collapsedMoveTreeNodes: [afterE4, afterE4E5]
    })
    fireEvent.click(screen.getByRole('tab', { name: 'Details' }))

    fireEvent.click(screen.getByRole('button', { name: 'Delete position' }))
    expect(screen.getByRole('alertdialog')).toHaveTextContent(
      'This will delete 2 positions in total, including any positions orphaned by the deletion.'
    )
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(Object.keys(JSON.parse(
      localStorage.getItem('calicoChessGraphState') || '{}'
    ).positions)).toHaveLength(4)

    fireEvent.click(screen.getByRole('button', { name: 'Delete position' }))
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole(
      'button',
      { name: 'Delete position' }
    ))
    await waitFor(() => {
      const savedState = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
      expect(Object.keys(savedState.positions)).toEqual([INITIAL_POSITION_ID, afterD4])
      expect(savedState.positions[INITIAL_POSITION_ID].moves).toEqual([
        expect.objectContaining({ uci: 'd2d4', targetPositionId: afterD4 })
      ])
      expect(savedState.positions[afterD4].moves).toEqual([])
      expect(savedState.currentPositionId).toBe(INITIAL_POSITION_ID)
      expect(savedState.positionTags).toEqual({})
      expect(savedState.reviewSchedule).toEqual({})
      expect(savedState.collapsedMoveTreeNodes).toEqual([])
      expect(savedState.moveTags).toEqual({
        [INITIAL_POSITION_ID]: {},
        [afterD4]: {}
      })
    })
  })

  it('preserves a descendant position that remains reachable through a transposition', async () => {
    const state = graphState()
    state.positions[INITIAL_POSITION_ID].moves.push({
      san: 'd4',
      uci: 'd2d4',
      targetPositionId: afterE4E5
    })
    renderWithProvider(<MoveExplorer />, state)
    fireEvent.click(screen.getByRole('tab', { name: 'Details' }))

    fireEvent.click(screen.getByRole('button', { name: 'Delete position' }))
    expect(screen.getByRole('alertdialog')).toHaveTextContent(
      'This will delete 1 position in total, including any positions orphaned by the deletion.'
    )
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole(
      'button',
      { name: 'Delete position' }
    ))

    await waitFor(() => {
      const savedState = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
      expect(savedState.positions).not.toHaveProperty(afterE4)
      expect(savedState.positions).toHaveProperty(afterE4E5)
      expect(savedState.positions[INITIAL_POSITION_ID].moves).toEqual([
        expect.objectContaining({ uci: 'd2d4', targetPositionId: afterE4E5 })
      ])
    })
  })

  it('adds, edits, and clears a position comment', async () => {
    renderWithProvider(<MoveExplorer />, graphState())
    fireEvent.click(screen.getByRole('tab', { name: 'Details' }))

    fireEvent.click(screen.getByRole('button', { name: 'Add comment' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Position comment' }), {
      target: { value: '  A useful note  ' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save comment' }))

    expect(screen.getByText('A useful note')).toBeInTheDocument()
    await waitFor(() => {
      const savedState = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
      expect(savedState.positions[afterE4].comment).toBe('A useful note')
    })

    fireEvent.click(screen.getByRole('button', { name: 'Edit comment' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Position comment' }), {
      target: { value: 'An updated note' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save comment' }))

    expect(screen.getByText('An updated note')).toBeInTheDocument()
    await waitFor(() => {
      const savedState = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
      expect(savedState.positions[afterE4].comment).toBe('An updated note')
    })

    fireEvent.click(screen.getByRole('button', { name: 'Edit comment' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Position comment' }), {
      target: { value: '' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save comment' }))

    expect(screen.queryByText('An updated note')).not.toBeInTheDocument()
    await waitFor(() => {
      const savedState = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
      expect(savedState.positions[afterE4]).not.toHaveProperty('comment')
    })
  })

  it('copies the current position FEN to the clipboard', async () => {
    const clipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText }
    })

    try {
      renderWithProvider(<MoveExplorer />, graphState())
      fireEvent.click(screen.getByRole('tab', { name: 'Details' }))
      fireEvent.click(screen.getByRole('button', { name: 'Copy FEN to clipboard' }))

      await waitFor(() => {
        expect(writeText).toHaveBeenCalledWith(graphState().positions[afterE4].fen)
        expect(screen.getByRole('status')).toHaveTextContent('FEN copied to clipboard.')
      })
    } finally {
      if (clipboardDescriptor) {
        Object.defineProperty(navigator, 'clipboard', clipboardDescriptor)
      } else {
        Reflect.deleteProperty(navigator, 'clipboard')
      }
    }
  })

  it('reports when copying the current position FEN fails', async () => {
    const clipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
    const writeText = vi.fn().mockRejectedValue(new Error('Clipboard unavailable'))
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText }
    })

    try {
      renderWithProvider(<MoveExplorer />, graphState())
      fireEvent.click(screen.getByRole('tab', { name: 'Details' }))
      fireEvent.click(screen.getByRole('button', { name: 'Copy FEN to clipboard' }))

      await waitFor(() => {
        expect(screen.getByRole('status')).toHaveTextContent('Unable to copy FEN.')
      })
    } finally {
      if (clipboardDescriptor) {
        Object.defineProperty(navigator, 'clipboard', clipboardDescriptor)
      } else {
        Reflect.deleteProperty(navigator, 'clipboard')
      }
    }
  })

  it('does not render a Lichess link in the Details panel', () => {
    renderWithProvider(<MoveExplorer />, graphState())
    fireEvent.click(screen.getByRole('tab', { name: 'Details' }))

    expect(screen.queryByRole('link', { name: 'Open position in Lichess analysis' }))
      .not.toBeInTheDocument()
  })

  it('shows incoming and outgoing moves in Details without a Connections tab', () => {
    renderWithProvider(<MoveExplorer />, graphState())
    fireEvent.click(screen.getByRole('tab', { name: 'Details' }))

    expect(screen.queryByRole('tab', { name: 'Connections' })).not.toBeInTheDocument()
    expect(screen.getByText('Moves into this position')).toBeInTheDocument()
    expect(screen.getByText('Moves out of this position')).toBeInTheDocument()
    expect(screen.getByText('e4')).toBeInTheDocument()
    expect(screen.getByText('e5')).toBeInTheDocument()
  })

  it('shows comment bubbles for incoming and outgoing moves in Details', () => {
    const state = graphState()
    state.positions[INITIAL_POSITION_ID].moves[0].comment = 'Opening note'
    state.positions[afterE4].moves[0].comment = 'Reply note'
    renderWithProvider(<MoveExplorer />, state)
    fireEvent.click(screen.getByRole('tab', { name: 'Details' }))

    const incomingComment = screen.getByRole('button', { name: 'Edit comment for move e4' })
    expect(incomingComment).toHaveAttribute('title', 'Opening note')
    expect(screen.queryByText('Opening note')).not.toBeInTheDocument()
    fireEvent.click(incomingComment)
    expect(screen.getByRole('textbox', { name: 'Comment for move e4' }))
      .toHaveValue('Opening note')
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))

    const outgoingComment = screen.getByRole('button', { name: 'Edit comment for move e5' })
    expect(outgoingComment).toHaveAttribute('title', 'Reply note')
    expect(screen.queryByText('Reply note')).not.toBeInTheDocument()
    fireEvent.click(outgoingComment)
    expect(screen.getByRole('textbox', { name: 'Comment for move e5' }))
      .toHaveValue('Reply note')
  })

  it('reorders outgoing moves by dragging and uses the new order in the Move Tree', async () => {
    const state = graphState(INITIAL_POSITION_ID)
    state.positions[INITIAL_POSITION_ID].moves = [
      { san: 'e4', uci: 'e2e4', targetPositionId: afterE4 },
      { san: 'd4', uci: 'd2d4', targetPositionId: afterE4E5 }
    ]
    renderWithProvider(<MoveExplorer />, state)
    fireEvent.click(screen.getByRole('tab', { name: 'Details' }))

    const e4Entry = screen.getByRole('button', { name: 'e4' }).closest('.edge-entry')
    const d4Entry = screen.getByRole('button', { name: 'd4' }).closest('.edge-entry')
    expect(e4Entry).not.toBeNull()
    expect(d4Entry).not.toBeNull()
    const dataTransfer = {
      effectAllowed: '',
      dropEffect: '',
      setData: vi.fn(),
      getData: vi.fn().mockReturnValue('')
    }

    fireEvent.dragStart(e4Entry!, { dataTransfer })
    fireEvent.dragOver(d4Entry!, { dataTransfer, clientX: 100 })
    fireEvent.dragOver(d4Entry!, { dataTransfer, clientX: 100 })
    expect(
      within(screen.getByRole('region', { name: 'Moves out of this position' }))
        .getAllByRole('button')
        .map(button => button.textContent)
    ).toEqual(['d4', 'e4'])
    fireEvent.drop(d4Entry!, { dataTransfer })

    await waitFor(() => {
      const savedMoves = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
        .positions[INITIAL_POSITION_ID].moves
      expect(savedMoves.map((move: PositionMove) => move.uci)).toEqual(['d2d4', 'e2e4'])
    })

    fireEvent.click(screen.getByRole('tab', { name: 'Move Tree' }))
    expect(screen.getAllByRole('treeitem')[0]).toHaveTextContent(/^1\.d4/)
  })

  it('does not offer deletion for the initial position', () => {
    renderWithProvider(<MoveExplorer />, graphState(INITIAL_POSITION_ID))
    fireEvent.click(screen.getByRole('tab', { name: 'Details' }))

    expect(screen.queryByRole('button', { name: 'Delete position' })).not.toBeInTheDocument()
  })

  it('navigates to the source position when clicking an incoming move', () => {
    renderWithProvider(<MoveExplorer />, graphState())
    fireEvent.click(screen.getByRole('tab', { name: 'Details' }))
    expect(screen.queryByRole('button', { name: 'From position' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'e4' }))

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

  it('uses the initial FEN for the starting node', () => {
    expect(createInitialPosition().fen).toBe(INITIAL_POSITION_FEN)
  })
})
