import { createContext, useCallback, useContext, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useAppState } from './AppStateContext'
import './ConfirmationDialog.css'

export interface ConfirmationOptions {
  title: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  destructive?: boolean
}

interface ConfirmationRequest extends ConfirmationOptions {
  resolve: (confirmed: boolean) => void
}

interface ConfirmationDialogContextValue {
  confirm: (options: ConfirmationOptions) => Promise<boolean>
}

const ConfirmationDialogContext = createContext<ConfirmationDialogContextValue | undefined>(undefined)

export function ConfirmationDialogProvider({ children }: { children: ReactNode }) {
  const { currentTheme } = useAppState()
  const [requests, setRequests] = useState<ConfirmationRequest[]>([])
  const activeRequest = requests[0]

  const confirm = useCallback((options: ConfirmationOptions) => new Promise<boolean>((resolve) => {
    setRequests(current => [...current, { ...options, resolve }])
  }), [])

  const respond = useCallback((confirmed: boolean) => {
    if (!activeRequest) return
    activeRequest.resolve(confirmed)
    setRequests(current => current.slice(1))
  }, [activeRequest])

  const content = (
    <ConfirmationDialogContext.Provider value={{ confirm }}>
      {children}
      {activeRequest && createPortal(
        <div
          className="app-confirmation-overlay"
          onClick={event => {
            if (event.target === event.currentTarget) respond(false)
          }}
        >
          <section
            className="app-confirmation-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="app-confirmation-title"
            aria-describedby="app-confirmation-message"
            onKeyDown={event => {
              if (event.key === 'Escape') {
                event.stopPropagation()
                respond(false)
              }
            }}
            style={{
              backgroundColor: currentTheme.cardBackground,
              color: currentTheme.foreground
            }}
          >
            <header
              className="app-confirmation-header"
              style={{ backgroundColor: currentTheme.headerBackground }}
            >
              <h2 id="app-confirmation-title">{activeRequest.title}</h2>
            </header>
            <div className="app-confirmation-content">
              <p id="app-confirmation-message">{activeRequest.message}</p>
              <div className="app-confirmation-actions">
                <button
                  type="button"
                  className="app-confirmation-cancel"
                  onClick={() => respond(false)}
                  autoFocus
                >
                  {activeRequest.cancelLabel ?? 'Cancel'}
                </button>
                <button
                  type="button"
                  className="app-confirmation-submit"
                  onClick={() => respond(true)}
                  style={{
                    backgroundColor: activeRequest.destructive ? '#f44336' : currentTheme.accent
                  }}
                >
                  {activeRequest.confirmLabel ?? 'Confirm'}
                </button>
              </div>
            </div>
          </section>
        </div>,
        document.body
      )}
    </ConfirmationDialogContext.Provider>
  )

  return content
}

export function useConfirmationDialog() {
  const context = useContext(ConfirmationDialogContext)
  if (!context) {
    throw new Error('useConfirmationDialog must be used within a ConfirmationDialogProvider')
  }
  return context
}
