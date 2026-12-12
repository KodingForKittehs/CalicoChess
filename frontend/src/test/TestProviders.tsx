import type { ReactElement } from 'react'
import { AppStateProvider } from '../contexts/AppStateContext'
import { ConfirmationDialogProvider } from '../contexts/ConfirmationDialogContext'

export function TestProviders({ children }: { children: ReactElement }) {
  return (
    <AppStateProvider>
      <ConfirmationDialogProvider>{children}</ConfirmationDialogProvider>
    </AppStateProvider>
  )
}
