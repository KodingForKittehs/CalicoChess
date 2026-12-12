import type { MouseEvent } from 'react'
import { useAppState } from '../contexts/useAppState'
import './StatsModal.css'

interface StatsModalProps {
  isOpen: boolean
  onClose: () => void
}

function StatsModal({ isOpen, onClose }: StatsModalProps) {
  const { state, currentTheme } = useAppState()

  if (!isOpen) return null

  const positions = Object.values(state.positions)
  const positionCount = positions.length
  const moveCount = positions.reduce((total, position) => total + position.moves.length, 0)
  const reviewedPositionCount = positions.filter(
    position => (state.reviewSchedule[position.id]?.attempts ?? 0) > 0
  ).length

  const handleOverlayClick = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) {
      onClose()
    }
  }

  return (
    <div className="stats-overlay" onClick={handleOverlayClick}>
      <section
        className="stats-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="stats-title"
        style={{
          backgroundColor: currentTheme.cardBackground,
          color: currentTheme.foreground
        }}
      >
        <header
          className="stats-header"
          style={{
            backgroundColor: currentTheme.headerBackground,
            color: currentTheme.headerForeground
          }}
        >
          <h2 id="stats-title">Stats</h2>
          <button
            className="stats-close-button"
            type="button"
            onClick={onClose}
            aria-label="Close stats"
          >
            ×
          </button>
        </header>
        <div className="stats-content">
          <dl className="stats-grid">
            <div className="stats-item">
              <dt>Unique positions</dt>
              <dd>{positionCount.toLocaleString()}</dd>
            </div>
            <div className="stats-item">
              <dt>Recorded moves</dt>
              <dd>{moveCount.toLocaleString()}</dd>
            </div>
            <div className="stats-item">
              <dt>Tags</dt>
              <dd>{state.tags.length.toLocaleString()}</dd>
            </div>
            <div
              className="stats-item"
              title="Positions with at least one study attempt"
            >
              <dt>Reviewed positions</dt>
              <dd>{reviewedPositionCount.toLocaleString()}</dd>
            </div>
          </dl>
        </div>
      </section>
    </div>
  )
}

export default StatsModal
