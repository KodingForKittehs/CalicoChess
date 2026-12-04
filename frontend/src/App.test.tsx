import { describe, it, expect } from 'vitest'
import { screen, fireEvent } from '@testing-library/react'
import { renderWithProvider } from './test/testUtils'
import App from './App'

describe('App', () => {
  it('renders without crashing', () => {
    renderWithProvider(<App />)
    expect(screen.getByText('No active tag')).toBeInTheDocument()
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
    expect(screen.getByText('Move Explorer')).toBeInTheDocument()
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

  it('opens tag selector when active tag button is clicked', () => {
    const { container } = renderWithProvider(<App />)
    
    // Modal should not be visible initially
    expect(container.querySelector('.tag-selector')).not.toBeInTheDocument()
    
    // Click the active tag selector
    fireEvent.click(screen.getByText('No active tag'))
    
    // Modal should now be visible
    expect(container.querySelector('.tag-selector')).toBeInTheDocument()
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
