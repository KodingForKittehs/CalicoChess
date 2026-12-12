import { describe, expect, it } from 'vitest'
import { useState } from 'react'
import { act, fireEvent, screen } from '@testing-library/react'
import { renderWithProvider } from '../test/testUtils'
import { useConfirmationDialog } from './ConfirmationDialogContext'

function ConfirmationTrigger() {
  const { confirm } = useConfirmationDialog()
  const [result, setResult] = useState<string>()

  return (
    <>
      <button
        type="button"
        onClick={async () => {
          const confirmed = await confirm({ title: 'Confirm action', message: 'Continue?' })
          setResult(String(confirmed))
        }}
      >
        Open confirmation
      </button>
      <output>{result}</output>
    </>
  )
}

describe('ConfirmationDialogProvider', () => {
  it('dismisses the confirmation when the overlay is clicked', async () => {
    renderWithProvider(<ConfirmationTrigger />)

    fireEvent.click(screen.getByRole('button', { name: 'Open confirmation' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Confirm action' })
    await act(async () => {
      fireEvent.click(dialog.parentElement!)
    })

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(screen.getByText('false')).toBeInTheDocument()
  })

  it('does not dismiss the confirmation when the dialog is clicked', async () => {
    renderWithProvider(<ConfirmationTrigger />)

    fireEvent.click(screen.getByRole('button', { name: 'Open confirmation' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Confirm action' })
    fireEvent.click(dialog)

    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  })
})
