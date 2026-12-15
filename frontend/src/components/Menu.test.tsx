import { describe, it, expect, vi } from 'vitest'
import { screen, fireEvent } from '@testing-library/react'
import { renderWithProvider } from '../test/testUtils'
import Menu from './Menu'

describe('Menu', () => {
  it('renders study, tag management, and settings controls', () => {
    renderWithProvider(<Menu />)

    expect(screen.getByText('Study')).toBeInTheDocument()
    expect(screen.getByText('Tags')).toBeInTheDocument()
    expect(screen.getByText('Settings')).toBeInTheDocument()
    expect(screen.queryByText('Stats')).not.toBeInTheDocument()
  })

  it('calls menu handlers', () => {
    const onSettings = vi.fn()
    const onTags = vi.fn()
    const onStudy = vi.fn()
    renderWithProvider(<Menu onSettings={onSettings} onTags={onTags} onStudy={onStudy} />)

    fireEvent.click(screen.getByText('Study'))
    fireEvent.click(screen.getByText('Tags'))
    fireEvent.click(screen.getByText('Settings'))

    expect(onStudy).toHaveBeenCalledOnce()
    expect(onTags).toHaveBeenCalledOnce()
    expect(onSettings).toHaveBeenCalledOnce()
  })
})
