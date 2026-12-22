import { describe, it, expect } from 'vitest'
import { screen, fireEvent, within } from '@testing-library/react'
import { renderWithProvider } from './test/testUtils'
import App from './App'
import { DEFAULT_STATE, INITIAL_POSITION_ID } from './utils/appState'
import versionFile from './version.json'

describe('App', () => {
  it('renders without crashing', () => {
    renderWithProvider(<App />)
    expect(screen.getByText('Study')).toBeInTheDocument()
  })

  it('links the project name and displays the version separately', () => {
    renderWithProvider(<App />, { preferences: { theme: 'blue' } })
    const projectLink = screen.getByRole('link', { name: 'Calico Chess' })
    expect(projectLink).toHaveAttribute(
      'href',
      'https://github.com/KodingForKittehs/CalicoChess'
    )
    expect(projectLink).toHaveStyle({ color: '#ffffff' })
    expect(projectLink).not.toHaveTextContent('Version')
    expect(projectLink.parentElement).toHaveTextContent(
      `Calico Chess - Version ${versionFile.version}`
    )
  })

  it('renders a visually hidden descriptive introduction', () => {
    const { container } = renderWithProvider(<App />)
    expect(container.querySelector('.visually-hidden')).toBeInTheDocument()
    expect(screen.getByRole('heading', {
      name: 'Study and organize chess positions',
      hidden: true
    })).toBeInTheDocument()
    expect(screen.getByText(/chess position study tool/)).toBeInTheDocument()
  })

  it('renders Menu component', () => {
    renderWithProvider(<App />)
    expect(screen.getByText('Tags')).toBeInTheDocument()
    expect(screen.getByText('Settings')).toBeInTheDocument()
  })

  it('renders Chessboard component', () => {
    const { container } = renderWithProvider(<App />)
    expect(container.querySelector('.chessboard-container')).toBeInTheDocument()
  })

  it('renders MoveExplorer component', () => {
    renderWithProvider(<App />)
    expect(screen.getByRole('tab', { name: 'Move Tree' })).toBeInTheDocument()
  })

  it('opens Stats with a summary of positions, moves, tags, and reviewed positions', () => {
    const tag = { id: 'tag-white', name: 'White', createdAt: '', updatedAt: '' }
    const nextPositionId = 'after-e4'
    const { container } = renderWithProvider(<App />, {
      tags: [tag],
      positions: {
        ...DEFAULT_STATE.positions,
        [INITIAL_POSITION_ID]: {
          ...DEFAULT_STATE.positions[INITIAL_POSITION_ID],
          moves: [{
            san: 'e4',
            uci: 'e2e4',
            targetPositionId: nextPositionId
          }]
        },
        [nextPositionId]: {
          id: nextPositionId,
          fen: DEFAULT_STATE.positions[INITIAL_POSITION_ID].fen,
          moves: []
        }
      },
      reviewSchedule: {
        [INITIAL_POSITION_ID]: {
          repetitions: 1,
          intervalDays: 1,
          easeFactor: 2.5,
          dueAt: '',
          attempts: 1,
          successes: 1,
          failures: 0,
          lastReviewedAt: ''
        }
      }
    })

    expect(container.querySelector('.stats-modal')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Stats' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByText('Settings'))
    fireEvent.click(screen.getByRole('button', { name: 'View Stats' }))

    const stats = screen.getByRole('dialog', { name: 'Stats' })
    expect(container.querySelector('.settings-modal')).not.toBeInTheDocument()
    expect(within(stats).getByText('Unique positions')).toBeInTheDocument()
    expect(within(stats).getByText('Recorded moves')).toBeInTheDocument()
    expect(within(stats).getByText('Tags')).toBeInTheDocument()
    expect(within(stats).getByText('Reviewed positions')).toBeInTheDocument()
    expect(Array.from(container.querySelectorAll('.stats-item dd')).map(value => value.textContent))
      .toEqual(['2', '1', '1', '1'])

    fireEvent.click(within(stats).getByRole('button', { name: 'Close stats' }))
    expect(container.querySelector('.stats-modal')).not.toBeInTheDocument()
  }, 15000)

  it('supports swapping the board and move explorer order', () => {
    const { container } = renderWithProvider(<App />, {
      preferences: { swapBoardExplorer: true }
    })

    expect(container.querySelector('.main-content > .move-explorer')).toBeInTheDocument()
  })

  it('opens settings modal when Settings button is clicked', () => {
    const { container } = renderWithProvider(<App />)
    
    // Modal should not be visible initially
    expect(container.querySelector('.settings-modal')).not.toBeInTheDocument()
    
    // Click Settings button
    fireEvent.click(screen.getByText('Settings'))
    
    // Modal should now be visible
    expect(container.querySelector('.settings-modal')).toBeInTheDocument()
    expect(container.querySelector('.settings-header')).toBeInTheDocument()
  })

  it('opens tag manager when the Tags button is clicked', () => {
    const { container } = renderWithProvider(<App />)
    
    // Modal should not be visible initially
    expect(container.querySelector('.tag-manager')).not.toBeInTheDocument()
    
    // Click Tags button
    fireEvent.click(screen.getByText('Tags'))
    
    // Modal should now be visible
    expect(container.querySelector('.tag-manager')).toBeInTheDocument()
    expect(screen.getByText('Tag Manager')).toBeInTheDocument()
  })

  it('opens the tag-filtered spaced repetition setup', () => {
    renderWithProvider(<App />)
    fireEvent.click(screen.getByText('Study'))
    expect(screen.getByRole('dialog')).toHaveTextContent('Choose tags to study')
    expect(screen.getByText(
      'Select one or more tags. Positions tagged directly or through an outgoing move are included.'
    )).toBeInTheDocument()
  })

  it('keeps selected study tags when starting a session', () => {
    const tag = { id: 'tag-white', name: 'White', createdAt: '', updatedAt: '' }
    const positionId = 'study-position'
    renderWithProvider(<App />, {
      tags: [tag],
      positions: {
        ...DEFAULT_STATE.positions,
        [positionId]: {
          id: positionId,
          fen: DEFAULT_STATE.positions[INITIAL_POSITION_ID].fen,
          moves: [{ san: 'e4', uci: 'e2e4', targetPositionId: INITIAL_POSITION_ID }]
        }
      },
      positionTags: { [positionId]: [tag.id] }
    })

    fireEvent.click(screen.getByText('Study'))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'White' }))
    fireEvent.click(screen.getByText('Start study'))

    expect(screen.getByText('Studying: White')).toBeInTheDocument()
    expect(screen.queryByText('Find any recorded move from this position.')).not.toBeInTheDocument()
    fireEvent.click(screen.getByText('End Study'))
    expect(screen.getByRole('tab', { name: 'Move Tree' })).toBeInTheDocument()
  })

  it('closes modals when their close handlers are called', () => {
    const { container } = renderWithProvider(<App />)
    
    // Open and close settings
    fireEvent.click(screen.getByText('Settings'))
    expect(container.querySelector('.settings-modal')).toBeInTheDocument()
    fireEvent.click(screen.getAllByText('×')[0])
    expect(container.querySelector('.settings-modal')).not.toBeInTheDocument()
  })
})
