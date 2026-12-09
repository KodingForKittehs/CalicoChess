import { useState } from 'react'
import { useAppState } from '../contexts/AppStateContext'
import {
  getDueStudyPositionIds,
  getNextStudyDueAt,
  getStudyMoves,
  isPositionIncludedInStudy
} from '../utils/study'
import { playIncorrectMoveSound } from '../utils/moveSound'
import Chessboard from './Chessboard'
import './StudyMode.css'

interface StudyModeProps {
  isOpen: boolean
  isActive: boolean
  onStart: () => void
  onEnd: () => void
  onClose: () => void
}

function StudyMode({ isOpen, isActive, onStart, onEnd, onClose }: StudyModeProps) {
  const {
    state,
    currentTheme,
    navigateToPosition,
    recordStudyAttempt,
    togglePositionTag,
    updateBoardSize
  } = useAppState()
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([])
  const [currentPositionId, setCurrentPositionId] = useState<string | null>(null)
  const [result, setResult] = useState<{ succeeded: boolean; expectedMoves: string[] } | null>(null)
  const studyTags = state.tags.filter(tag => tag.usedForStudies !== false)

  const startStudy = () => {
    const firstPositionId = getDueStudyPositionIds(state, selectedTagIds)[0] || null
    setCurrentPositionId(firstPositionId)
    setResult(null)
    if (firstPositionId) navigateToPosition(firstPositionId)
    onStart()
  }

  const handleMove = (uci: string) => {
    if (!currentPositionId || result) return
    const expectedStudyMoves = getStudyMoves(state, currentPositionId, selectedTagIds)
    const matchedMove = expectedStudyMoves.find(move => move.uci === uci)
    const expectedMoves = expectedStudyMoves.map(move => move.san)
    const succeeded = Boolean(matchedMove)
    if (!succeeded) playIncorrectMoveSound()
    recordStudyAttempt(currentPositionId, succeeded)
    setResult({ succeeded, expectedMoves })
  }

  const showNextPosition = () => {
    const nextPositionId = getDueStudyPositionIds(state, selectedTagIds)[0] || null
    setCurrentPositionId(nextPositionId)
    setResult(null)
    if (nextPositionId) navigateToPosition(nextPositionId)
  }

  const toggleTag = (tagId: string) => {
    setSelectedTagIds(current =>
      current.includes(tagId) ? current.filter(id => id !== tagId) : [...current, tagId]
    )
  }

  if (isActive) {
    const currentPosition = currentPositionId ? state.positions[currentPositionId] : null
    const position = currentPosition &&
      isPositionIncludedInStudy(state, currentPosition.id, selectedTagIds)
      ? currentPosition
      : null
    const nextDueAt = getNextStudyDueAt(state, selectedTagIds)
    const reviewTotals = Object.values(state.reviewSchedule).reduce(
      (totals, review) => ({
        attempts: totals.attempts + review.attempts,
        successes: totals.successes + review.successes,
        failures: totals.failures + review.failures
      }),
      { attempts: 0, successes: 0, failures: 0 }
    )

    return (
      <div className="study-session">
        {position && (
          <Chessboard
            lightSquareColor={state.preferences.lightSquareColor}
            darkSquareColor={state.preferences.darkSquareColor}
            boardSize={state.preferences.boardSize}
            onBoardSizeChange={updateBoardSize}
            trainingMode
            onTrainingMove={handleMove}
          />
        )}
        <section
          className="study-panel"
          style={{ backgroundColor: currentTheme.cardBackground, color: currentTheme.foreground }}
          aria-label="Spaced repetition study"
        >
          <header className="study-panel-header" style={{ backgroundColor: currentTheme.headerBackground }}>
            <h2>Spaced Repetition</h2>
            <button type="button" onClick={onEnd} aria-label="End study">×</button>
          </header>
          <div className="study-panel-content">
            <p>
              Studying: {selectedTagIds.map(id => state.tags.find(tag => tag.id === id)?.name)
                .filter(Boolean).join(', ')}
            </p>
            {position ? (
              <>
                <p>
                  {getStudyMoves(state, position.id, selectedTagIds).length < position.moves.length
                    ? 'Find a move tagged for your selected study tags from this position.'
                    : 'Find any recorded move from this position.'}
                </p>
                <fieldset className="study-position-tags">
                  <legend>Tags for this position</legend>
                  {state.tags.length ? (
                    <div className="study-tag-list">
                      {state.tags.map(tag => {
                        const isSelected = (state.positionTags[position.id] || []).includes(tag.id)
                        return (
                          <button
                            key={tag.id}
                            type="button"
                            className="study-tag"
                            aria-pressed={isSelected}
                            onClick={() => togglePositionTag(position.id, tag.id)}
                            style={{
                              backgroundColor: isSelected ? currentTheme.accent : 'rgba(0, 0, 0, 0.05)',
                              color: isSelected ? '#ffffff' : currentTheme.foreground
                            }}
                          >
                            {tag.name}
                          </button>
                        )
                      })}
                    </div>
                  ) : (
                    <p>No tags yet. Create one in the Tag Manager after ending study.</p>
                  )}
                </fieldset>
                {result && (
                  <div role="status" className={result.succeeded ? 'study-result success' : 'study-result failure'}>
                    {result.succeeded
                      ? 'Correct!'
                      : `Not in your repertoire. Recorded moves: ${result.expectedMoves.join(', ')}`}
                  </div>
                )}
                {result && (
                  <button type="button" className="study-action" onClick={showNextPosition}>
                    Next position
                  </button>
                )}
              </>
            ) : (
              <p role="status" data-testid="study-caught-up">
                No selected positions are due now.
                {nextDueAt && ` Next review: ${new Date(nextDueAt).toLocaleString()}.`}
              </p>
            )}
            <p className="study-statistics">
              Attempts: {reviewTotals.attempts} · Correct: {reviewTotals.successes} · Missed: {reviewTotals.failures}
            </p>
            <button type="button" className="study-action secondary" onClick={onEnd}>
              End study
            </button>
          </div>
        </section>
      </div>
    )
  }

  if (!isOpen) return null

  const selectedPositionCount = getDueStudyPositionIds(state, selectedTagIds).length

  return (
    <div className="study-overlay">
      <section
        className="study-setup"
        style={{ backgroundColor: currentTheme.cardBackground, color: currentTheme.foreground }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="study-title"
      >
        <header className="study-panel-header" style={{ backgroundColor: currentTheme.headerBackground }}>
          <h2 id="study-title">Choose tags to study</h2>
          <button type="button" onClick={onClose} aria-label="Close">×</button>
        </header>
        <div className="study-panel-content">
          <p>Select one or more tags. Positions tagged directly or through an outgoing move are included.</p>
          {studyTags.length ? (
            <div className="study-tag-list">
              {studyTags.map(tag => (
                <button
                  key={tag.id}
                  type="button"
                  className="study-tag"
                  aria-pressed={selectedTagIds.includes(tag.id)}
                  onClick={() => toggleTag(tag.id)}
                  style={{
                    backgroundColor: selectedTagIds.includes(tag.id)
                      ? currentTheme.accent
                      : 'rgba(0, 0, 0, 0.05)',
                    color: selectedTagIds.includes(tag.id) ? '#ffffff' : currentTheme.foreground
                  }}
                >
                  {tag.name}
                </button>
              ))}
            </div>
          ) : (
            <p>
              {state.tags.length
                ? 'No study tags enabled. Enable “Used for studies” on a tag before studying.'
                : 'No tags yet. Add tags and assign them to positions before studying.'}
            </p>
          )}
          <p>{selectedPositionCount} positions due now</p>
          <div className="study-setup-actions">
            <button type="button" className="study-action" onClick={startStudy} disabled={!selectedTagIds.length}>
              Start study
            </button>
            <button type="button" className="study-action secondary" onClick={onClose}>Cancel</button>
          </div>
        </div>
      </section>
    </div>
  )
}

export default StudyMode
