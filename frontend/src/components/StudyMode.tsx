import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAppState } from '../contexts/useAppState'
import {
  getAllStudyPositionIds,
  getDueStudyPositionIds,
  getLastMoveToPosition,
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
    updateBoardSize,
    updateStudyAutoAdvanceSeconds
  } = useAppState()
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([])
  const [studyAllPositions, setStudyAllPositions] = useState(false)
  const [currentPositionId, setCurrentPositionId] = useState<string | null>(null)
  const [skippedPositionIds, setSkippedPositionIds] = useState<Set<string>>(new Set())
  const [completedPositionIds, setCompletedPositionIds] = useState<Set<string>>(new Set())
  const [result, setResult] = useState<{
    succeeded: boolean
    expectedMoves: string[]
    wrongMoveComment?: string
    expectedMoveComments: { uci: string; san: string; comment: string }[]
  } | null>(null)
  const studyTags = state.tags.filter(tag => tag.usedForStudies !== false)
  const studyPositionIds = useMemo(
    () => studyAllPositions
      ? getAllStudyPositionIds(state, selectedTagIds)
      : getDueStudyPositionIds(state, selectedTagIds),
    [selectedTagIds, state, studyAllPositions]
  )

  const startStudy = () => {
    const firstPositionId = studyPositionIds[0] || null
    setCurrentPositionId(firstPositionId)
    setSkippedPositionIds(new Set())
    setCompletedPositionIds(new Set())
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
    setCompletedPositionIds(current => new Set(current).add(currentPositionId))
    const wrongMoveComment = succeeded
      ? undefined
      : state.positions[currentPositionId]?.moves.find(move => move.uci === uci)?.comment
    const expectedMoveComments = succeeded
      ? []
      : expectedStudyMoves.flatMap(move =>
        move.comment ? [{ uci: move.uci, san: move.san, comment: move.comment }] : []
      )
    setResult({ succeeded, expectedMoves, wrongMoveComment, expectedMoveComments })
  }

  const showNextPosition = useCallback(() => {
    const nextPositionId = studyPositionIds.find(positionId =>
      !skippedPositionIds.has(positionId) && !completedPositionIds.has(positionId)
    ) || null
    setCurrentPositionId(nextPositionId)
    setResult(null)
    if (nextPositionId) navigateToPosition(nextPositionId)
  }, [
    completedPositionIds,
    navigateToPosition,
    skippedPositionIds,
    studyPositionIds
  ])

  const studyAutoAdvanceSeconds = state.preferences.studyAutoAdvanceSeconds
  useEffect(() => {
    if (
      !isActive ||
      !result ||
      !result.succeeded ||
      !Number.isFinite(studyAutoAdvanceSeconds) ||
      studyAutoAdvanceSeconds <= 0
    ) return

    const timeoutId = window.setTimeout(
      showNextPosition,
      Math.min(studyAutoAdvanceSeconds * 1000, 2_147_483_647)
    )
    return () => window.clearTimeout(timeoutId)
  }, [isActive, result, showNextPosition, studyAutoAdvanceSeconds])

  const skipPosition = () => {
    if (!currentPositionId) return
    const nextSkippedPositionIds = new Set(skippedPositionIds)
    nextSkippedPositionIds.add(currentPositionId)
    setSkippedPositionIds(nextSkippedPositionIds)
    const nextPositionId = studyPositionIds.find(positionId =>
      !nextSkippedPositionIds.has(positionId) && !completedPositionIds.has(positionId)
    ) || null
    setCurrentPositionId(nextPositionId)
    setResult(null)
    if (nextPositionId) navigateToPosition(nextPositionId)
  }

  const toggleTag = (tagId: string) => {
    setSelectedTagIds(current =>
      current.includes(tagId) ? current.filter(id => id !== tagId) : [...current, tagId]
    )
  }

  const handleOverlayClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) {
      onClose()
    }
  }

  if (isActive) {
    const currentPosition = currentPositionId ? state.positions[currentPositionId] : null
    const position = currentPosition &&
      isPositionIncludedInStudy(state, currentPosition.id, selectedTagIds)
      ? currentPosition
      : null
    const nextDueAt = getNextStudyDueAt(state, selectedTagIds)
    const remainingPositionCount = studyPositionIds.filter(positionId =>
      !skippedPositionIds.has(positionId) && !completedPositionIds.has(positionId)
    ).length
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
            lastMoveUci={getLastMoveToPosition(state, position.id)?.uci}
            onTrainingMove={handleMove}
          />
        )}
        <section
          className="study-panel"
          style={{ backgroundColor: currentTheme.cardBackground, color: currentTheme.foreground }}
          aria-label="Spaced repetition study"
        >
          <header
            className="study-panel-header"
            style={{
              backgroundColor: currentTheme.headerBackground,
              color: currentTheme.headerForeground
            }}
          >
            <h2>Spaced Repetition</h2>
            <button type="button" onClick={onEnd} aria-label="End study">×</button>
          </header>
          <div className="study-panel-content">
            <p>
              Studying: {selectedTagIds.map(id => state.tags.find(tag => tag.id === id)?.name)
                .filter(Boolean).join(', ')}
            </p>
            <p aria-live="polite">
              {remainingPositionCount} {remainingPositionCount === 1 ? 'position' : 'positions'} remaining to be studied
            </p>
            {position ? (
              <>
                {getStudyMoves(state, position.id, selectedTagIds).length < position.moves.length && (
                  <p>Find a move tagged for your selected study tags from this position.</p>
                )}
                {result && (
                  <div role="status" className={result.succeeded ? 'study-result success' : 'study-result failure'}>
                    {result.succeeded
                      ? 'Correct!'
                      : `Not in your repertoire. Recorded moves: ${result.expectedMoves.join(', ')}`}
                    {result.wrongMoveComment && <p>{result.wrongMoveComment}</p>}
                    {result.expectedMoveComments.map(move => (
                      <p key={move.uci}><strong>{move.san}:</strong> {move.comment}</p>
                    ))}
                  </div>
                )}
                {result && (
                  <button type="button" className="study-action" onClick={showNextPosition}>
                    Next position
                  </button>
                )}
                {!result && (
                  <button type="button" className="study-action secondary" onClick={skipPosition}>
                    Skip position
                  </button>
                )}
              </>
            ) : (
              skippedPositionIds.size > 0 ? (
                <p role="status" data-testid="study-skipped">
                  No more unskipped positions in this session. {studyAllPositions
                    ? 'Skipped positions remain available for another session.'
                    : 'Skipped positions remain due.'}
                </p>
              ) : studyAllPositions && completedPositionIds.size > 0 ? (
                <p role="status" data-testid="study-complete">
                  No more positions to study in this session.
                </p>
              ) : nextDueAt && (
                <p role="status" data-testid="study-caught-up">
                  Next review: {new Date(nextDueAt).toLocaleString()}.
                </p>
              )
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

  const selectedPositionCount = studyPositionIds.length

  return (
    <div className="study-overlay" onClick={handleOverlayClick}>
      <section
        className="study-setup"
        style={{ backgroundColor: currentTheme.cardBackground, color: currentTheme.foreground }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="study-title"
      >
        <header
          className="study-panel-header"
          style={{
            backgroundColor: currentTheme.headerBackground,
            color: currentTheme.headerForeground
          }}
        >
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
          <label className="study-all-positions-option">
            <input
              type="checkbox"
              checked={studyAllPositions}
              onChange={event => setStudyAllPositions(event.target.checked)}
            />
            Study all positions and moves with selected tags, regardless of review history
          </label>
          <div className="study-auto-advance-option">
            <label htmlFor="study-auto-advance-seconds">
              Automatically continue after (seconds; 0 disables)
            </label>
            <input
              id="study-auto-advance-seconds"
              type="number"
              min="0"
              step="any"
              value={studyAutoAdvanceSeconds}
              onChange={event => {
                const seconds = Number(event.target.value)
                if (Number.isFinite(seconds) && seconds >= 0) {
                  updateStudyAutoAdvanceSeconds(seconds)
                }
              }}
            />
          </div>
          <p>
            {selectedPositionCount} {studyAllPositions ? 'positions to study' : 'positions due now'}
          </p>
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
