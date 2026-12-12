import { createContext, useContext } from 'react'

export interface ConfirmationOptions {
  title: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  destructive?: boolean
}

interface ConfirmationDialogContextValue {
  confirm: (options: ConfirmationOptions) => Promise<boolean>
}

export const ConfirmationDialogContext = createContext<ConfirmationDialogContextValue | undefined>(undefined)

export function useConfirmationDialog() {
  const context = useContext(ConfirmationDialogContext)
  if (!context) {
    throw new Error('useConfirmationDialog must be used within a ConfirmationDialogProvider')
  }
  return context
}
