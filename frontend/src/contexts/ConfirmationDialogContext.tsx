import { useCallback, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useAppState } from './useAppState'
import { ConfirmationDialogContext } from './useConfirmationDialog'
import type { ConfirmationOptions } from './useConfirmationDialog'
import './ConfirmationDialog.css'

interface ConfirmationRequest extends ConfirmationOptions {
  resolve: (confirmed: boolean) => void
}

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
              style={{
                backgroundColor: currentTheme.headerBackground,
                color: currentTheme.headerForeground
              }}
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
