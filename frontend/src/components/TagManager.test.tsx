import { describe, it, expect, vi } from 'vitest'
import { screen, fireEvent, waitFor, within } from '@testing-library/react'
import TagManager from './TagManager'
import { renderWithProvider } from '../test/testUtils'

describe('TagManager', () => {
  it('does not render when closed', () => {
    const { container } = renderWithProvider(<TagManager isOpen={false} onClose={vi.fn()} />)
    expect(container.firstChild).toBeNull()
  })

  it('closes on an outside click but not a click inside the dialog', () => {
    const onClose = vi.fn()
    const { container } = renderWithProvider(<TagManager isOpen onClose={onClose} />)

    fireEvent.click(container.querySelector('.tag-manager')!)
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.click(container.querySelector('.tag-manager-overlay')!)
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('creates, renames, and deletes tags after confirmation', async () => {
    renderWithProvider(<TagManager isOpen onClose={vi.fn()} />)

    expect(screen.getByText('No tags yet. Create one above!')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Name:'), { target: { value: 'Sicilian Defense' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create Tag' }))
    expect(await screen.findByText('Sicilian Defense')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
    fireEvent.change(screen.getByDisplayValue('Sicilian Defense'), { target: { value: 'Sicilian' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Sicilian')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Delete tag?' })
    expect(dialog).toBeInTheDocument()
    expect(screen.getByText('Are you sure you want to delete "Sicilian"?')).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(screen.queryByText('Sicilian')).not.toBeInTheDocument())
  })

  it('cancels tag deletion from the custom confirmation dialog', () => {
    renderWithProvider(<TagManager isOpen onClose={vi.fn()} />, {
      tags: [{ id: 'tag-1', name: 'Opening', createdAt: '', updatedAt: '' }]
    })
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByText('Opening')).toBeInTheDocument()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('shows the number of positions and moves assigned to each tag', () => {
    renderWithProvider(<TagManager isOpen onClose={vi.fn()} />, {
      tags: [{ id: 'tag-1', name: 'Opening', createdAt: '', updatedAt: '' }],
      positions: {
        start: {
          id: 'start',
          fen: 'start-fen',
          moves: [
            { san: 'e4', uci: 'e2e4', targetPositionId: 'after-e4' },
            { san: 'd4', uci: 'd2d4', targetPositionId: 'after-d4' }
          ]
        },
        'after-e4': { id: 'after-e4', fen: 'e4-fen', moves: [] },
        'after-d4': { id: 'after-d4', fen: 'd4-fen', moves: [] }
      },
      positionTags: {
        start: ['tag-1'],
        'after-e4': ['tag-1']
      },
      moveTags: {
        start: {
          'e2e4': ['tag-1'],
          'd2d4': ['tag-1']
        }
      }
    })

    expect(screen.getByText('2 positions · 2 moves')).toBeInTheDocument()
  })

  it('updates study and Move Tree properties for a tag', async () => {
    renderWithProvider(<TagManager isOpen onClose={vi.fn()} />)
    fireEvent.change(screen.getByLabelText('Name:'), { target: { value: 'Reference' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create Tag' }))

    const studyCheckbox = await screen.findByRole('checkbox', { name: 'Used for studies' })
    const moveTreeCheckbox = screen.getByRole('checkbox', { name: 'Show tag in Move Tree' })
    expect(studyCheckbox).toBeChecked()
    expect(moveTreeCheckbox).toBeChecked()

    fireEvent.click(studyCheckbox)
    fireEvent.click(moveTreeCheckbox)
    await waitFor(() => {
      const state = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
      expect(state.tags[0]).toMatchObject({ usedForStudies: false, showInMoveTree: false })
    })
  })
})
