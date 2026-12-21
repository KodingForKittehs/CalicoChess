import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProvider } from '../test/testUtils'
import { DEFAULT_STATE, INITIAL_POSITION_ID, type AppState } from '../utils/appState'
import type { PositionReview } from '../utils/appState'
import { playIncorrectMoveSound } from '../utils/moveSound'
import StudyMode from './StudyMode'

vi.mock('../utils/moveSound', () => ({
  playIncorrectMoveSound: vi.fn()
}))

vi.mock('./Chessboard', () => ({
  default: ({
    onTrainingMove,
    lastMoveUci
  }: {
    onTrainingMove: (uci: string) => void
    lastMoveUci?: string
  }) => (
    <>
      <div data-testid="last-move-uci">{lastMoveUci}</div>
      <button onClick={() => onTrainingMove('e2e4')}>Submit recorded move</button>
      <button onClick={() => onTrainingMove('d2d4')}>Submit alternate recorded move</button>
      <button onClick={() => onTrainingMove('e2e3')}>Submit unrecorded move</button>
    </>
  )
}))

const tag = { id: 'tag-white', name: 'White', createdAt: '', updatedAt: '' }
const disabledStudyTag = {
  id: 'tag-not-for-study',
  name: 'Reference',
  createdAt: '',
  updatedAt: '',
  usedForStudies: false
}
const positionId = 'study-position'
const position = {
  id: positionId,
  fen: DEFAULT_STATE.positions[INITIAL_POSITION_ID].fen,
  moves: [{ san: 'e4', uci: 'e2e4', targetPositionId: INITIAL_POSITION_ID }]
}

function makeState(reviewSchedule: Record<string, PositionReview> = {}): Partial<AppState> {
  return {
    tags: [tag],
    positions: { ...DEFAULT_STATE.positions, [positionId]: position },
    positionTags: { [positionId]: [tag.id] },
    reviewSchedule
  }
}

describe('StudyMode', () => {
  it('renders nothing when setup and study are closed', () => {
    const { container } = renderWithProvider(
      <StudyMode isOpen={false} isActive={false} onStart={vi.fn()} onEnd={vi.fn()} onClose={vi.fn()} />
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('automatically advances after the configured delay and persists that setting', async () => {
    vi.useFakeTimers()
    try {
      const onStart = vi.fn()
      const view = renderWithProvider(
        <StudyMode isOpen isActive={false} onStart={onStart} onEnd={vi.fn()} onClose={vi.fn()} />,
        makeState()
      )

      const delayInput = screen.getByLabelText(
        'Automatically continue after (seconds; 0 disables)'
      )
      fireEvent.change(delayInput, { target: { value: '2' } })
      expect(delayInput).toHaveValue(2)
      expect(JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
        .preferences.studyAutoAdvanceSeconds).toBe(2)

      fireEvent.click(screen.getByRole('button', { name: 'White' }))
      fireEvent.click(screen.getByText('Start study'))
      view.rerender(
        <StudyMode isOpen={false} isActive onStart={onStart} onEnd={vi.fn()} onClose={vi.fn()} />
      )
      fireEvent.click(screen.getByText('Submit recorded move'))
      expect(screen.getByRole('status')).toHaveTextContent('Correct!')

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1999)
      })
      expect(screen.getByRole('status')).toHaveTextContent('Correct!')

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1)
      })
      expect(screen.getByTestId('study-caught-up')).toHaveTextContent('Next review:')
      expect(screen.queryByRole('button', { name: 'Next position' })).not.toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not automatically advance after an incorrect answer', async () => {
    vi.useFakeTimers()
    try {
      const onStart = vi.fn()
      const state = makeState()
      const secondPositionId = 'study-position-2'
      state.positions = {
        ...state.positions,
        [secondPositionId]: {
          ...position,
          id: secondPositionId
        }
      }
      state.positionTags = {
        ...state.positionTags,
        [secondPositionId]: [tag.id]
      }
      const view = renderWithProvider(
        <StudyMode isOpen isActive={false} onStart={onStart} onEnd={vi.fn()} onClose={vi.fn()} />,
        state
      )

      fireEvent.change(
        screen.getByLabelText('Automatically continue after (seconds; 0 disables)'),
        { target: { value: '2' } }
      )
      fireEvent.click(screen.getByRole('button', { name: 'White' }))
      fireEvent.click(screen.getByText('Start study'))
      view.rerender(
        <StudyMode isOpen={false} isActive onStart={onStart} onEnd={vi.fn()} onClose={vi.fn()} />
      )
      fireEvent.click(screen.getByText('Submit unrecorded move'))

      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000)
      })

      expect(screen.getByRole('status')).toHaveTextContent(
        'Not in your repertoire. Recorded moves: e4'
      )
      expect(screen.getByRole('button', { name: 'Next position' })).toBeInTheDocument()
      expect(screen.getByText('1 position remaining to be studied')).toBeInTheDocument()
    } finally {
      vi.mocked(playIncorrectMoveSound).mockClear()
      vi.useRealTimers()
    }
  })

  it('only offers tags enabled for study', () => {
    renderWithProvider(
      <StudyMode isOpen isActive={false} onStart={vi.fn()} onEnd={vi.fn()} onClose={vi.fn()} />,
      { ...makeState(), tags: [tag, disabledStudyTag] }
    )

    expect(screen.getByRole('button', { name: 'White' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reference' })).not.toBeInTheDocument()
  })

  it('closes on an outside click but not a click inside the setup dialog', () => {
    const onClose = vi.fn()
    const { container } = renderWithProvider(
      <StudyMode isOpen isActive={false} onStart={vi.fn()} onEnd={vi.fn()} onClose={onClose} />
    )

    fireEvent.click(container.querySelector('.study-setup')!)
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.click(container.querySelector('.study-overlay')!)
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('filters by selected tags, records a correct move, and advances to the next due card', async () => {
    const onStart = vi.fn()
    const onEnd = vi.fn()
    const onClose = vi.fn()
    const { rerender } = renderWithProvider(
      <StudyMode isOpen isActive={false} onStart={onStart} onEnd={onEnd} onClose={onClose} />,
      makeState()
    )

    expect(screen.getByText('0 positions due now')).toBeInTheDocument()
    const tagButton = screen.getByRole('button', { name: 'White' })
    expect(tagButton).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(tagButton)
    expect(tagButton).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('1 positions due now')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Start study'))
    expect(onStart).toHaveBeenCalledOnce()

    rerender(<StudyMode isOpen={false} isActive onStart={onStart} onEnd={onEnd} onClose={onClose} />)
    expect(screen.getByText('Studying: White')).toBeInTheDocument()
    expect(screen.getByText('1 position remaining to be studied')).toBeInTheDocument()
    expect(screen.getByTestId('last-move-uci')).toHaveTextContent('')
    fireEvent.click(screen.getByText('Submit recorded move'))
    expect(screen.getByRole('status')).toHaveTextContent('Correct!')
    expect(screen.getByText('0 positions remaining to be studied')).toBeInTheDocument()
    expect(playIncorrectMoveSound).not.toHaveBeenCalled()
    fireEvent.click(screen.getByText('Next position'))
    expect(screen.queryByText('No selected positions are due now.')).not.toBeInTheDocument()
    fireEvent.click(screen.getByText('End study'))
    expect(onEnd).toHaveBeenCalledOnce()

    await waitFor(() => {
      const state = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
      expect(state.reviewSchedule[positionId]).toMatchObject({ successes: 1, failures: 0 })
    })

  })

  it('skips a position without recording an attempt and continues with another due position', async () => {
    const secondPositionId = 'study-position-2'
    const state = makeState()
    state.positions = {
      ...state.positions,
      [secondPositionId]: {
        id: secondPositionId,
        fen: position.fen,
        moves: [{ san: 'd4', uci: 'd2d4', targetPositionId: INITIAL_POSITION_ID }]
      }
    }
    state.positionTags = {
      [positionId]: [tag.id],
      [secondPositionId]: [tag.id]
    }
    const onStart = vi.fn()
    const view = renderWithProvider(
      <StudyMode isOpen isActive={false} onStart={onStart} onEnd={vi.fn()} onClose={vi.fn()} />,
      state
    )

    fireEvent.click(screen.getByRole('button', { name: 'White' }))
    fireEvent.click(screen.getByText('Start study'))
    view.rerender(
      <StudyMode isOpen={false} isActive onStart={onStart} onEnd={vi.fn()} onClose={vi.fn()} />
    )
    expect(screen.getByText('2 positions remaining to be studied')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Skip position' }))
    expect(screen.getByText('1 position remaining to be studied')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Submit alternate recorded move' }))
    expect(screen.getByRole('status')).toHaveTextContent('Correct!')

    await waitFor(() => {
      const savedState = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
      expect(savedState.reviewSchedule[positionId]).toBeUndefined()
      expect(savedState.reviewSchedule[secondPositionId]).toMatchObject({ successes: 1, attempts: 1 })
    })
  })

  it('keeps a skipped position due without recording an attempt when it is the only card', () => {
    const onStart = vi.fn()
    const view = renderWithProvider(
      <StudyMode isOpen isActive={false} onStart={onStart} onEnd={vi.fn()} onClose={vi.fn()} />,
      makeState()
    )

    fireEvent.click(screen.getByRole('button', { name: 'White' }))
    fireEvent.click(screen.getByText('Start study'))
    view.rerender(
      <StudyMode isOpen={false} isActive onStart={onStart} onEnd={vi.fn()} onClose={vi.fn()} />
    )
    fireEvent.click(screen.getByRole('button', { name: 'Skip position' }))

    expect(screen.getByTestId('study-skipped')).toHaveTextContent('Skipped positions remain due.')
    expect(screen.queryByRole('button', { name: 'Skip position' })).not.toBeInTheDocument()
    const savedState = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
    expect(savedState.reviewSchedule?.[positionId]).toBeUndefined()
  })

  it('shows the move leading to a studied position', () => {
    const state = makeState()
    state.positions = {
      ...state.positions,
      [INITIAL_POSITION_ID]: {
        ...state.positions[INITIAL_POSITION_ID],
        moves: [{ san: 'e4', uci: 'e2e4', targetPositionId: positionId }]
      },
      'alternate-source': {
        id: 'alternate-source',
        fen: position.fen,
        moves: [{ san: 'd4', uci: 'd2d4', targetPositionId: positionId }]
      }
    }
    const onStart = vi.fn()
    const view = renderWithProvider(
      <StudyMode isOpen isActive={false} onStart={onStart} onEnd={vi.fn()} onClose={vi.fn()} />,
      state
    )

    fireEvent.click(screen.getByRole('button', { name: 'White' }))
    fireEvent.click(screen.getByText('Start study'))
    view.rerender(
      <StudyMode isOpen={false} isActive onStart={onStart} onEnd={vi.fn()} onClose={vi.fn()} />
    )

    expect(screen.getByTestId('last-move-uci')).toHaveTextContent('e2e4')
  })

  it('reports misses and due dates, and handles empty tag selection', () => {
    const futureReview: PositionReview = {
      repetitions: 1,
      intervalDays: 1,
      easeFactor: 2.5,
      dueAt: '2999-01-01T00:00:00.000Z',
      attempts: 1,
      successes: 1,
      failures: 0,
      lastReviewedAt: '2026-01-01T00:00:00.000Z'
    }
    const onStart = vi.fn()
    const view = renderWithProvider(
      <StudyMode isOpen isActive={false} onStart={onStart} onEnd={vi.fn()} onClose={vi.fn()} />,
      makeState({ [positionId]: futureReview })
    )

    expect(screen.getByText('0 positions due now')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'White' }))
    fireEvent.click(screen.getByText('Start study'))
    view.rerender(
      <StudyMode isOpen={false} isActive onStart={onStart} onEnd={vi.fn()} onClose={vi.fn()} />
    )
    expect(screen.getByTestId('study-caught-up')).toHaveTextContent('Next review:')
    expect(screen.queryByRole('button', { name: 'Submit recorded move' })).not.toBeInTheDocument()

    view.unmount()
    const onClose = vi.fn()
    const dueView = renderWithProvider(
      <StudyMode isOpen isActive={false} onStart={onStart} onEnd={vi.fn()} onClose={onClose} />,
      makeState()
    )
    fireEvent.click(screen.getByRole('button', { name: 'White' }))
    fireEvent.click(screen.getByText('Start study'))
    dueView.rerender(
      <StudyMode isOpen={false} isActive onStart={onStart} onEnd={vi.fn()} onClose={vi.fn()} />
    )
    fireEvent.click(screen.getByText('Submit unrecorded move'))
    expect(screen.getByRole('status')).toHaveTextContent('Not in your repertoire. Recorded moves: e4')
    expect(playIncorrectMoveSound).toHaveBeenCalledOnce()

    dueView.rerender(
      <StudyMode isOpen isActive={false} onStart={onStart} onEnd={vi.fn()} onClose={onClose} />
    )
    expect(screen.getByText('Choose tags to study')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Cancel'))
    expect(onClose).toHaveBeenCalledOnce()
    dueView.unmount()

    const emptyOnClose = vi.fn()
    const emptyView = renderWithProvider(
      <StudyMode isOpen isActive={false} onStart={onStart} onEnd={vi.fn()} onClose={emptyOnClose} />,
      { ...makeState(), tags: [] }
    )
    expect(screen.getByText(/No tags yet/)).toBeInTheDocument()
    expect(screen.getByText('Start study')).toBeDisabled()
    fireEvent.click(screen.getByText('Cancel'))
    expect(emptyOnClose).toHaveBeenCalledOnce()
    emptyView.unmount()
  })

  it('studies scheduled positions when all tagged positions are requested and records new attempts', async () => {
    const futureReview: PositionReview = {
      repetitions: 1,
      intervalDays: 1,
      easeFactor: 2.5,
      dueAt: '2999-01-01T00:00:00.000Z',
      attempts: 1,
      successes: 1,
      failures: 0,
      lastReviewedAt: '2026-01-01T00:00:00.000Z'
    }
    const onStart = vi.fn()
    const view = renderWithProvider(
      <StudyMode isOpen isActive={false} onStart={onStart} onEnd={vi.fn()} onClose={vi.fn()} />,
      makeState({ [positionId]: futureReview })
    )

    fireEvent.click(screen.getByRole('button', { name: 'White' }))
    expect(screen.getByText('0 positions due now')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('checkbox', {
      name: 'Study all positions and moves with selected tags, regardless of review history'
    }))
    expect(screen.getByText('1 positions to study')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Start study'))
    view.rerender(
      <StudyMode isOpen={false} isActive onStart={onStart} onEnd={vi.fn()} onClose={vi.fn()} />
    )

    fireEvent.click(screen.getByText('Submit recorded move'))
    expect(screen.getByText('0 positions remaining to be studied')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Next position'))
    expect(screen.getByTestId('study-complete')).toHaveTextContent(
      'No more positions to study in this session.'
    )
    expect(screen.queryByRole('button', { name: 'Submit recorded move' })).not.toBeInTheDocument()
    await waitFor(() => {
      const savedState = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
      expect(savedState.reviewSchedule[positionId].attempts).toBe(2)
    })
  })

  it('uses selected move tags to constrain study answers while retaining alternate moves', () => {
    const state = makeState()
    state.positions = {
      ...state.positions,
      [positionId]: {
        ...position,
        moves: [
          { ...position.moves[0], comment: 'This is the repertoire move.' },
          {
            san: 'd4',
            uci: 'd2d4',
            targetPositionId: INITIAL_POSITION_ID,
            comment: 'This move gives up the center.'
          }
        ]
      }
    }
    state.positionTags = {}
    state.moveTags = { [positionId]: { 'e2e4': [tag.id] } }
    const onStart = vi.fn()
    const view = renderWithProvider(
      <StudyMode isOpen isActive={false} onStart={onStart} onEnd={vi.fn()} onClose={vi.fn()} />,
      state
    )

    fireEvent.click(screen.getByRole('button', { name: 'White' }))
    expect(screen.getByText('1 positions due now')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Start study'))
    view.rerender(
      <StudyMode isOpen={false} isActive onStart={onStart} onEnd={vi.fn()} onClose={vi.fn()} />
    )

    expect(screen.getByText(/Find a move tagged/)).toBeInTheDocument()
    fireEvent.click(screen.getByText('Submit alternate recorded move'))
    expect(screen.getByRole('status')).toHaveTextContent('Not in your repertoire. Recorded moves: e4')
    expect(screen.getByRole('status')).toHaveTextContent('This move gives up the center.')
    expect(screen.getByRole('status')).toHaveTextContent('e4: This is the repertoire move.')
    expect(playIncorrectMoveSound).toHaveBeenCalledTimes(2)
  })
})
