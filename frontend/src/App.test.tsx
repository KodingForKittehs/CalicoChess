import { describe, it, expect } from 'vitest'
import { screen, fireEvent, within } from '@testing-library/react'
import { renderWithProvider } from './test/testUtils'
import App from './App'
import { DEFAULT_STATE, INITIAL_POSITION_ID } from './utils/appState'

describe('App', () => {
  it('renders without crashing', () => {
    renderWithProvider(<App />)
    expect(screen.getByText('Study Positions')).toBeInTheDocument()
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
    expect(screen.getByText('Manage Tags')).toBeInTheDocument()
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

  it('opens tag manager when Manage Tags button is clicked', () => {
    const { container } = renderWithProvider(<App />)
    
    // Modal should not be visible initially
    expect(container.querySelector('.tag-manager')).not.toBeInTheDocument()
    
    // Click Manage Tags button
    fireEvent.click(screen.getByText('Manage Tags'))
    
    // Modal should now be visible
    expect(container.querySelector('.tag-manager')).toBeInTheDocument()
    expect(screen.getByText('Tag Manager')).toBeInTheDocument()
  })

  it('opens the tag-filtered spaced repetition setup', () => {
    renderWithProvider(<App />)
    fireEvent.click(screen.getByText('Study Positions'))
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

    fireEvent.click(screen.getByText('Study Positions'))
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
