import { describe, it, expect, vi } from 'vitest'
import { screen, fireEvent } from '@testing-library/react'
import TagSelector from './TagSelector'
import { renderWithProvider } from '../test/testUtils'

describe('TagSelector', () => {
  it('does not render when closed', () => {
    const { container } = renderWithProvider(<TagSelector isOpen={false} onClose={vi.fn()} />)
    expect(container.firstChild).toBeNull()
  })

  it('shows tags and selects an active tag', () => {
    const onClose = vi.fn()
    renderWithProvider(<TagSelector isOpen onClose={onClose} />, {
      tags: [{ id: 'tag-1', name: 'Sicilian Defense', createdAt: '', updatedAt: '' }]
    })

    expect(screen.getByText('Select Tag')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Use Tag' }))
    expect(onClose).toHaveBeenCalledOnce()
    expect(JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}').selectedTagId).toBe('tag-1')
  })

  it('clears the active tag', () => {
    renderWithProvider(<TagSelector isOpen onClose={vi.fn()} />, {
      tags: [{ id: 'tag-1', name: 'Sicilian Defense', createdAt: '', updatedAt: '' }],
      selectedTagId: 'tag-1'
    })

    fireEvent.click(screen.getByRole('button', { name: 'No active tag' }))
    expect(JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}').selectedTagId).toBeNull()
  })
})
