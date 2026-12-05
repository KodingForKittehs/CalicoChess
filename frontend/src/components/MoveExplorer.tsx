import React, { useRef, useState } from 'react'
import { useAppState } from '../contexts/AppStateContext'
import { INITIAL_POSITION_ID } from '../utils/appState'
import './MoveExplorer.css'

const MoveExplorer: React.FC = () => {
  const [activeView, setActiveView] = useState<'moves' | 'details'>('moves')
  const [isTagEditorOpen, setIsTagEditorOpen] = useState(false)
  const [draftTagIds, setDraftTagIds] = useState<string[]>([])
  const [copyFenStatus, setCopyFenStatus] = useState<'copied' | 'error' | null>(null)
  const {
    currentTheme,
    state,
    updateMoveExplorerDimensions,
    navigateToPosition,
    togglePositionTag
  } = useAppState()
  const dimensions = {
    width: state.preferences.moveExplorerWidth,
    height: state.preferences.moveExplorerHeight
  }

  const isDraggingRef = useRef(false)
  const startPosRef = useRef({ x: 0, y: 0, width: 0, height: 0 })

  const currentPositionId = state.currentPositionId
  const currentPosition = state.positions[currentPositionId]
  const currentPositionTagIds = state.positionTags[currentPositionId] || []
  const currentPositionTags = state.tags.filter(tag => currentPositionTagIds.includes(tag.id))
  const incomingMoves = Object.values(state.positions).flatMap(position =>
    position.moves
      .filter(move => move.targetPositionId === currentPositionId)
      .map(move => ({ sourcePosition: position, move }))
  )

  const handleResizeStart = (e: React.MouseEvent) => {
    e.preventDefault()
    isDraggingRef.current = true
    startPosRef.current = {
      x: e.clientX,
      y: e.clientY,
      width: dimensions.width,
      height: dimensions.height
    }

    const handleMove = (ev: MouseEvent) => {
      if (!isDraggingRef.current) return
      const deltaX = ev.clientX - startPosRef.current.x
      const deltaY = ev.clientY - startPosRef.current.y
      const newWidth = Math.max(280, Math.min(600, startPosRef.current.width + deltaX))
      const newHeight = Math.max(300, Math.min(800, startPosRef.current.height + deltaY))
      updateMoveExplorerDimensions(newWidth, newHeight)
    }

    const handleEnd = () => {
      isDraggingRef.current = false
      document.removeEventListener('mousemove', handleMove)
      document.removeEventListener('mouseup', handleEnd)
    }

    document.addEventListener('mousemove', handleMove)
    document.addEventListener('mouseup', handleEnd)
  }

  const handleMoveClick = (targetNodeId: string) => {
    navigateToPosition(targetNodeId)
  }

  const handleCopyFen = async () => {
    if (!currentPosition) return

    try {
      await navigator.clipboard.writeText(currentPosition.fen)
      setCopyFenStatus('copied')
    } catch {
      setCopyFenStatus('error')
    }
  }

  const openTagEditor = () => {
    setDraftTagIds(currentPositionTagIds)
    setIsTagEditorOpen(true)
  }

  const savePositionTags = () => {
    const selectedTagIds = new Set(draftTagIds)
    currentPositionTagIds.forEach(tagId => {
      if (!selectedTagIds.has(tagId)) togglePositionTag(currentPositionId, tagId)
    })
    state.tags.forEach(tag => {
      if (selectedTagIds.has(tag.id) && !currentPositionTagIds.includes(tag.id)) {
        togglePositionTag(currentPositionId, tag.id)
      }
    })
    setIsTagEditorOpen(false)
  }

  const renderMoveTree = (
    nodeId: string,
    moveNumber: number = 1,
    depth: number = 0,
    visited: Set<string> = new Set()
  ): React.ReactNode => {
    if (visited.has(nodeId)) return null

    const node = state.positions[nodeId]
    if (!node || node.moves.length === 0) return null

    const isWhiteToMove = node.fen.split(' ')[1] === 'w'
    const newVisited = new Set(visited)
    newVisited.add(nodeId)

    return (
      <div className="move-tree-node" style={{ marginLeft: `${depth * 16}px` }}>
        {node.moves.map((move, index) => {
          const isMainLine = move.isMainLine
          const isCurrentPosition = move.targetPositionId === currentPositionId
          const targetTagIds = state.positionTags[move.targetPositionId] || []
          const moveTreeTags = state.tags.filter(tag =>
            targetTagIds.includes(tag.id) && tag.showInMoveTree === true
          )

          return (
            <div key={`${nodeId}-${move.uci}-${index}`} className="move-line">
              <span className="move-entry">
                {(isWhiteToMove || index > 0) && (
                  <span className="move-number" style={{ color: currentTheme.foreground }}>
                    {isWhiteToMove ? `${moveNumber}.` : `${moveNumber}...`}
                  </span>
                )}
                <span
                  className={`move-text ${isMainLine ? 'main-line' : 'variation'} ${isCurrentPosition ? 'current-position' : ''}`}
                  onClick={() => handleMoveClick(move.targetPositionId)}
                  style={{
                    color: isCurrentPosition ? currentTheme.accent : currentTheme.foreground,
                    fontWeight: isMainLine ? 'bold' : 'normal',
                    cursor: 'pointer'
                  }}
                  title={move.comment || 'Click to navigate'}
                >
                  {move.san}
                </span>
                {moveTreeTags.map(tag => (
                  <span key={tag.id} className="move-tag" style={{ backgroundColor: currentTheme.accent }}>
                    {tag.name}
                  </span>
                ))}
                {move.comment && (
                  <span className="move-comment" style={{ color: currentTheme.foreground }}>
                    {` {${move.comment}}`}
                  </span>
                )}
              </span>
              {renderMoveTree(
                move.targetPositionId,
                isWhiteToMove ? moveNumber + 1 : moveNumber,
                isMainLine ? depth : depth + 1,
                newVisited
              )}
            </div>
          )
        })}
      </div>
    )
  }

  return (
    <div
      className="move-explorer"
      style={{
        width: `${dimensions.width}px`,
        height: `${dimensions.height}px`,
        backgroundColor: currentTheme.cardBackground,
        color: currentTheme.foreground
      }}
    >
      <div className="move-explorer-header" style={{ backgroundColor: currentTheme.headerBackground }}>
        <div className="move-explorer-tabs" role="tablist" aria-label="Move Explorer views">
          {([
            ['moves', 'Move Tree'],
            ['details', 'Details']
          ] as const).map(([view, label]) => (
            <button
              key={view}
              id={`move-explorer-tab-${view}`}
              className="move-explorer-tab"
              type="button"
              role="tab"
              aria-selected={activeView === view}
              aria-controls="move-explorer-panel"
              onClick={() => setActiveView(view)}
              style={{
                color: currentTheme.foreground,
                borderBottomColor: activeView === view ? currentTheme.accent : 'transparent'
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="move-explorer-content">
        <div
          id="move-explorer-panel"
          className="move-explorer-panel"
          role="tabpanel"
          aria-labelledby={`move-explorer-tab-${activeView}`}
        >
          {activeView === 'details' && currentPosition && (
            <>
              <div className="position-info" style={{ color: currentTheme.foreground }}>
                <div className="current-position-heading">
                  <div className="current-position-label">Current Position</div>
                  <button
                    type="button"
                    className="copy-fen-button"
                    aria-label="Copy FEN to clipboard"
                    title="Copy FEN to clipboard"
                    onClick={handleCopyFen}
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <rect x="8" y="8" width="12" height="12" rx="2" />
                      <path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" />
                    </svg>
                  </button>
                  <a
                    className="lichess-analysis-link"
                    href={`https://lichess.org/analysis/fromPosition/${currentPosition.fen.replace(/ /g, '_')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Open position in Lichess analysis"
                    title="Open position in Lichess analysis"
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M14 3h7v7M21 3l-9 9" />
                      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                    </svg>
                  </a>
                  {copyFenStatus && (
                    <span className="copy-fen-status" role="status">
                      {copyFenStatus === 'copied' ? 'FEN copied to clipboard.' : 'Unable to copy FEN.'}
                    </span>
                  )}
                </div>
                <div className="position-fen">{currentPosition.fen}</div>
                {currentPosition.comment && <div className="position-comment">{currentPosition.comment}</div>}
                {currentPosition.evaluation && (
                  <div className="position-evaluation">Evaluation: {currentPosition.evaluation}</div>
                )}
                <div className="position-tags">
                  <div className="current-position-label">Tags</div>
                  {currentPositionTags.length ? currentPositionTags.map(tag => (
                    <span
                      key={tag.id}
                      className="position-tag"
                      style={{ backgroundColor: currentTheme.accent, color: '#ffffff' }}
                    >
                      {tag.name}
                    </span>
                  )) : <span className="no-position-tags">No tags assigned.</span>}
                  <button
                    type="button"
                    className="edit-position-tags"
                    onClick={openTagEditor}
                    style={{ color: currentTheme.accent }}
                  >
                    Edit tags
                  </button>
                </div>
              </div>
              <div className="position-edges">
                <section className="edge-section" aria-labelledby="incoming-edges-heading">
                  <h4 id="incoming-edges-heading">Moves into this position</h4>
                  {incomingMoves.length > 0 ? (
                    <div className="edge-moves">
                      {incomingMoves.map(({ sourcePosition, move }) => (
                        <div className="edge-entry" key={`${sourcePosition.id}-${move.uci}`}>
                          <button
                            type="button"
                            className="edge-move"
                            onClick={() => handleMoveClick(sourcePosition.id)}
                          >
                            {move.san}
                          </button>
                          {move.comment && <span className="move-comment">{move.comment}</span>}
                        </div>
                      ))}
                    </div>
                  ) : <p className="placeholder-text">No moves lead into this position.</p>}
                </section>

                <section className="edge-section" aria-labelledby="outgoing-edges-heading">
                  <h4 id="outgoing-edges-heading">Moves out of this position</h4>
                  {currentPosition.moves.length > 0 ? (
                    <div className="edge-moves">
                      {currentPosition.moves.map(move => (
                        <div className="edge-entry" key={`${currentPositionId}-${move.uci}`}>
                          <button
                            type="button"
                            className="edge-move"
                            onClick={() => handleMoveClick(move.targetPositionId)}
                          >
                            {move.san}
                          </button>
                          {move.comment && <span className="move-comment">{move.comment}</span>}
                        </div>
                      ))}
                    </div>
                  ) : <p className="placeholder-text">No moves lead out of this position.</p>}
                </section>
              </div>
            </>
          )}

          {activeView === 'moves' && (
            <div className="moves-display">
              {renderMoveTree(INITIAL_POSITION_ID)}
              {state.positions[INITIAL_POSITION_ID]?.moves.length === 0 && (
                <p className="placeholder-text" style={{ color: currentTheme.foreground }}>
                  No moves yet. Make a move on the board to grow the shared graph.
                </p>
              )}
            </div>
          )}

        </div>
      </div>

      {isTagEditorOpen && (
        <div className="position-tag-editor-overlay">
          <section
            className="position-tag-editor"
            style={{ backgroundColor: currentTheme.cardBackground, color: currentTheme.foreground }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="position-tag-editor-title"
          >
            <header
              className="position-tag-editor-header"
              style={{ backgroundColor: currentTheme.headerBackground }}
            >
              <h2 id="position-tag-editor-title">Edit position tags</h2>
              <button
                type="button"
                onClick={() => setIsTagEditorOpen(false)}
                aria-label="Close tag editor"
              >
                ×
              </button>
            </header>
            <div className="position-tag-editor-content">
              <p>Select any tags to assign to this position.</p>
              {state.tags.length ? (
                <div className="position-tag-options">
                  {state.tags.map(tag => {
                    const isSelected = draftTagIds.includes(tag.id)
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        className="position-tag-option"
                        aria-pressed={isSelected}
                        onClick={() => setDraftTagIds(current =>
                          isSelected ? current.filter(id => id !== tag.id) : [...current, tag.id]
                        )}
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
                <p>No tags yet. Create one in the Tag Manager.</p>
              )}
              <div className="position-tag-editor-actions">
                <button type="button" onClick={savePositionTags}>Save tags</button>
                <button type="button" onClick={() => setIsTagEditorOpen(false)}>Cancel</button>
              </div>
            </div>
          </section>
        </div>
      )}

      {!state.preferences.lockWindowResizing && (
        <div className="resize-handle" onMouseDown={handleResizeStart} title="Drag to resize" />
      )}
    </div>
  )
}

export default MoveExplorer
