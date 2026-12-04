import { describe, it, expect, vi } from 'vitest'
import { screen, fireEvent } from '@testing-library/react'
import { renderWithProvider } from '../test/testUtils'
import Menu from './Menu'

describe('Menu', () => {
  it('renders the tag and settings controls', () => {
    renderWithProvider(<Menu />)

    expect(screen.getByText('No active tag')).toBeInTheDocument()
    expect(screen.getByText('Manage Tags')).toBeInTheDocument()
    expect(screen.getByText('Settings')).toBeInTheDocument()
  })

  it('shows the active tag', () => {
    renderWithProvider(<Menu />, {
      tags: [{
        id: 'tag-1',
        name: 'Sicilian Defense',
        createdAt: '2024-01-01',
        updatedAt: '2024-01-01'
      }],
      selectedTagId: 'tag-1'
    })

    expect(screen.getByText('Active tag: Sicilian Defense')).toBeInTheDocument()
  })

  it('calls menu handlers', () => {
    const onSettings = vi.fn()
    const onTags = vi.fn()
    const onSelectTag = vi.fn()
    renderWithProvider(<Menu onSettings={onSettings} onTags={onTags} onSelectTag={onSelectTag} />)

    fireEvent.click(screen.getByText('No active tag'))
    fireEvent.click(screen.getByText('Manage Tags'))
    fireEvent.click(screen.getByText('Settings'))

    expect(onSelectTag).toHaveBeenCalledOnce()
    expect(onTags).toHaveBeenCalledOnce()
    expect(onSettings).toHaveBeenCalledOnce()
  })
})
