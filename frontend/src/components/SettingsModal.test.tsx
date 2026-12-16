import { describe, it, expect, vi } from 'vitest'
import { screen, fireEvent, waitFor, within } from '@testing-library/react'
import { renderWithProvider } from '../test/testUtils'
import SettingsModal from './SettingsModal'

describe('SettingsModal', () => {
  const mockOnClose = vi.fn()

  beforeEach(() => {
    mockOnClose.mockClear()
    localStorage.clear()
  })

  it('does not render when isOpen is false', () => {
    const { container } = renderWithProvider(
      <SettingsModal isOpen={false} onClose={mockOnClose} />
    )
    
    expect(container.querySelector('.settings-modal')).not.toBeInTheDocument()
  })

  it('keeps hooks consistent when opening and closing', () => {
    const { container, rerender } = renderWithProvider(
      <SettingsModal isOpen={true} onClose={mockOnClose} />
    )

    rerender(<SettingsModal isOpen={false} onClose={mockOnClose} />)
    expect(container.querySelector('.settings-modal')).not.toBeInTheDocument()

    rerender(<SettingsModal isOpen={true} onClose={mockOnClose} />)
    expect(container.querySelector('.settings-modal')).toBeInTheDocument()
  })

  it('renders when isOpen is true', () => {
    renderWithProvider(
      <SettingsModal isOpen={true} onClose={mockOnClose} />
    )
    
    expect(screen.getByText('Settings')).toBeInTheDocument()
    expect(screen.getByText('Color Theme')).toBeInTheDocument()
    expect(screen.getByText('Square Colors')).toBeInTheDocument()
    expect(screen.getByText('Preset Themes')).toBeInTheDocument()
    expect(screen.getByText('State Management')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'View Stats' })).toBeInTheDocument()
  })

  it('closes when close button is clicked', () => {
    renderWithProvider(
      <SettingsModal isOpen={true} onClose={mockOnClose} />
    )
    
    fireEvent.click(screen.getByText('×'))
    expect(mockOnClose).toHaveBeenCalledTimes(1)
  })

  it('closes when overlay is clicked', () => {
    const { container } = renderWithProvider(
      <SettingsModal isOpen={true} onClose={mockOnClose} />
    )
    
    const overlay = container.querySelector('.settings-overlay')!
    fireEvent.click(overlay)
    expect(mockOnClose).toHaveBeenCalledTimes(1)
  })

  it('does not close when modal content is clicked', () => {
    const { container } = renderWithProvider(
      <SettingsModal isOpen={true} onClose={mockOnClose} />
    )
    
    const modal = container.querySelector('.settings-modal')!
    fireEvent.click(modal)
    expect(mockOnClose).not.toHaveBeenCalled()
  })

  it('displays current colors', () => {
    renderWithProvider(
      <SettingsModal isOpen={true} onClose={mockOnClose} />
    )
    
    const lightInput = screen.getByLabelText('Light Squares') as HTMLInputElement
    const darkInput = screen.getByLabelText('Dark Squares') as HTMLInputElement
    
    expect(lightInput.value).toBe('#f0d9b5')
    expect(darkInput.value).toBe('#b58863')
  })

  it('updates light square color', async () => {
    renderWithProvider(
      <SettingsModal isOpen={true} onClose={mockOnClose} />
    )
    
    const lightInput = screen.getByLabelText('Light Squares') as HTMLInputElement
    fireEvent.change(lightInput, { target: { value: '#ffffff' } })
    
    await waitFor(() => {
      expect(lightInput.value).toBe('#ffffff')
    })
  })

  it('updates dark square color', async () => {
    renderWithProvider(
      <SettingsModal isOpen={true} onClose={mockOnClose} />
    )
    
    const darkInput = screen.getByLabelText('Dark Squares') as HTMLInputElement
    fireEvent.change(darkInput, { target: { value: '#000000' } })
    
    await waitFor(() => {
      expect(darkInput.value).toBe('#000000')
    })
  })

  it('applies preset board color theme', async () => {
    const { container } = renderWithProvider(
      <SettingsModal isOpen={true} onClose={mockOnClose} />
    )
    
    // Click the Blue board color preset theme (within preset-section)
    const presetSection = container.querySelector('.preset-section')
    const bluePreset = presetSection?.querySelector('[title="Blue"]') as HTMLElement
    fireEvent.click(bluePreset)
    
    await waitFor(() => {
      const lightInput = screen.getByLabelText('Light Squares') as HTMLInputElement
      const darkInput = screen.getByLabelText('Dark Squares') as HTMLInputElement
      
      expect(lightInput.value).toBe('#dee3e6')
      expect(darkInput.value).toBe('#8ca2ad')
    })
  })

  it('shows all board color preset themes', () => {
    const { container } = renderWithProvider(
      <SettingsModal isOpen={true} onClose={mockOnClose} />
    )
    
    const presetSection = container.querySelector('.preset-section')
    expect(presetSection?.querySelector('[title="Classic"]')).toBeInTheDocument()
    expect(presetSection?.querySelector('[title="Blue"]')).toBeInTheDocument()
    expect(presetSection?.querySelector('[title="Green"]')).toBeInTheDocument()
    expect(presetSection?.querySelector('[title="Brown"]')).toBeInTheDocument()
    expect(presetSection?.querySelector('[title="Purple"]')).toBeInTheDocument()
    expect(presetSection?.querySelector('[title="Grey"]')).toBeInTheDocument()
  })

  it('displays state management buttons', () => {
    renderWithProvider(
      <SettingsModal isOpen={true} onClose={mockOnClose} />
    )
    
    expect(screen.getByText('Export Settings')).toBeInTheDocument()
    expect(screen.getByText('Import Settings')).toBeInTheDocument()
    expect(screen.getByText('Import PGN')).toBeInTheDocument()
    expect(screen.getByText('Reset to Default')).toBeInTheDocument()
  })

  it('imports PGN variations as tagged moves', async () => {
    renderWithProvider(
      <SettingsModal isOpen={true} onClose={mockOnClose} />
    )
    const input = screen.getByLabelText('Import PGN') as HTMLInputElement
    const file = new File([
      '[Event "Test"]\n\n1. e4 e5 (1... c5) 2. Nf3 *'
    ], 'test-repertoire.pgn', { type: 'application/x-chess-pgn' })
    Object.defineProperty(file, 'text', {
      value: vi.fn().mockResolvedValue(
        '[Event "Test"]\n\n1. e4 e5 (1... c5) 2. Nf3 *'
      )
    })

    fireEvent.change(input, { target: { files: [file] } })

    await waitFor(() => {
      expect(screen.getByText(/Imported 4 moves \(4 new positions\) as "test-repertoire"/))
        .toBeInTheDocument()
    })
    await waitFor(() => {
      const savedState = JSON.parse(localStorage.getItem('calicoChessGraphState')!) as {
        positions: Record<string, { fen: string }>
        moveTags: Record<string, Record<string, string[]>>
      }
      expect(Object.values(savedState.positions).some(position =>
        position.fen.startsWith('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq')
      )).toBe(true)
      expect(Object.values(savedState.moveTags).flatMap(moves => Object.values(moves).flat()))
        .toHaveLength(4)
    })
  })

  it('resets settings with confirmation', async () => {
    renderWithProvider(
      <SettingsModal isOpen={true} onClose={mockOnClose} />
    )
    
    // Change color first
    const lightInput = screen.getByLabelText('Light Squares') as HTMLInputElement
    fireEvent.change(lightInput, { target: { value: '#123456' } })
    
    await waitFor(() => {
      expect(lightInput.value).toBe('#123456')
    })
    
    // Reset
    fireEvent.click(screen.getByText('Reset to Default'))
    const dialog = await screen.findByRole('alertdialog', { name: 'Reset to default?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reset' }))
    
    await waitFor(() => {
      expect(screen.getByText('Settings reset successfully!')).toBeInTheDocument()
    })
  })

  it('does not reset if user cancels confirmation', async () => {
    renderWithProvider(
      <SettingsModal isOpen={true} onClose={mockOnClose} />
    )
    
    fireEvent.click(screen.getByText('Reset to Default'))
    const dialog = await screen.findByRole('alertdialog', { name: 'Reset to default?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    
    expect(screen.queryByText('Settings reset successfully!')).not.toBeInTheDocument()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('shows all app theme options', () => {
    const { container } = renderWithProvider(
      <SettingsModal isOpen={true} onClose={mockOnClose} />
    )
    
    const themeSection = container.querySelector('.theme-section')
    expect(themeSection?.querySelector('[title="Calico"]')).toBeInTheDocument()
    expect(themeSection?.querySelector('[title="Orange Tabby"]')).toBeInTheDocument()
    expect(themeSection?.querySelector('[title="Russian Blue"]')).toBeInTheDocument()
    expect(themeSection?.querySelector('[title="Bombay"]')).toBeInTheDocument()
    expect(themeSection?.querySelector('[title="Norwegian Forest"]')).toBeInTheDocument()
    expect(themeSection?.querySelector('[title="Silver Tabby"]')).toBeInTheDocument()
  })

  it('uses dark header text for the light Calico and Silver Tabby themes', async () => {
    const { container } = renderWithProvider(
      <SettingsModal isOpen={true} onClose={mockOnClose} />
    )
    const header = container.querySelector('.settings-header')
    expect(header).toHaveStyle({ color: '#1a1a1a' })

    fireEvent.click(container.querySelector('[title="Silver Tabby"]') as HTMLElement)

    await waitFor(() => {
      expect(header).toHaveStyle({ color: '#202428' })
    })
  })

  it('displays current theme', () => {
    renderWithProvider(
      <SettingsModal isOpen={true} onClose={mockOnClose} />
    )
    
    expect(screen.getByText(/Current theme:/)).toBeInTheDocument()
    const themeInfo = screen.getByText(/Current theme:/)
    expect(themeInfo.textContent).toContain('Calico')
  })

  it('changes app theme when theme button is clicked', async () => {
    const { container } = renderWithProvider(
      <SettingsModal isOpen={true} onClose={mockOnClose} />
    )
    
    const themeSection = container.querySelector('.theme-section')
    const darkTheme = themeSection?.querySelector('[title="Bombay"]') as HTMLElement
    
    fireEvent.click(darkTheme)
    
    await waitFor(() => {
      expect(darkTheme.classList.contains('active')).toBe(true)
    })
  })

  it('toggles swapBoardExplorer preference via checkbox', () => {
    const { container } = renderWithProvider(
      <SettingsModal isOpen={true} onClose={mockOnClose} />
    )

    const leftRadio = container.querySelector('input[name="boardPosition"][value="left"]') as HTMLInputElement
    const rightRadio = container.querySelector('input[name="boardPosition"][value="right"]') as HTMLInputElement
    expect(leftRadio).toBeInTheDocument()
    expect(rightRadio).toBeInTheDocument()

    // Default should be left (swap false)
    expect(leftRadio.checked).toBe(true)
    expect(rightRadio.checked).toBe(false)

    // Select right (board on right)
    fireEvent.click(rightRadio)

    const saved = JSON.parse(localStorage.getItem('calicoChessGraphState')!)
    expect(saved.preferences.swapBoardExplorer).toBe(true)
  })

  it('updates the automatic first-move preference from Settings', async () => {
    renderWithProvider(
      <SettingsModal isOpen={true} onClose={mockOnClose} />
    )

    const autoSelectFirstMove = screen.getByRole('checkbox', {
      name: 'Choose first move automatically'
    })
    expect(autoSelectFirstMove).not.toBeChecked()

    fireEvent.click(autoSelectFirstMove)

    expect(autoSelectFirstMove).toBeChecked()
    await waitFor(() => {
      expect(JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
        .preferences.autoSelectFirstMove).toBe(true)
    })
  })
})
