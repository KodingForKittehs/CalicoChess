import React, { useRef, useState } from 'react'
import { useAppState } from '../contexts/AppStateContext'
import { INITIAL_POSITION_ID } from '../utils/appState'
import './MoveExplorer.css'

const MoveExplorer: React.FC = () => {
  const [activeView, setActiveView] = useState<'moves' | 'details' | 'edges'>('moves')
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

  const handleBackToRoot = () => {
    navigateToPosition(INITIAL_POSITION_ID)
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
        <h3>Move Explorer</h3>
        {currentPositionId !== INITIAL_POSITION_ID && (
          <button
            className="back-button"
            onClick={handleBackToRoot}
            style={{ backgroundColor: currentTheme.accent, color: '#ffffff' }}
            title="Back to starting position"
          >
            ⟲
          </button>
        )}
      </div>

      <div className="move-explorer-content">
        <div className="move-explorer-tabs" role="tablist" aria-label="Move Explorer views">
          {([
            ['moves', 'Moves'],
            ['details', 'Details'],
            ['edges', 'Edges']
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

        <div
          id="move-explorer-panel"
          className="move-explorer-panel"
          role="tabpanel"
          aria-labelledby={`move-explorer-tab-${activeView}`}
        >
          {activeView === 'details' && currentPosition && (
            <div className="position-info" style={{ color: currentTheme.foreground }}>
              <div className="current-position-label">Current Position</div>
              <div className="position-fen">{currentPosition.fen}</div>
              {currentPosition.comment && <div className="position-comment">{currentPosition.comment}</div>}
              {currentPosition.evaluation && (
                <div className="position-evaluation">Evaluation: {currentPosition.evaluation}</div>
              )}
              {state.tags.length > 0 && (
                <div className="position-tags">
                  <div className="current-position-label">Tags</div>
                  {state.tags.map(tag => (
                    <label key={tag.id} className="position-tag">
                      <input
                        type="checkbox"
                        checked={currentPositionTagIds.includes(tag.id)}
                        onChange={() => togglePositionTag(currentPositionId, tag.id)}
                      />
                      {tag.name}
                    </label>
                  ))}
                </div>
              )}
            </div>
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

          {activeView === 'edges' && currentPosition && (
            <div className="position-edges">
              <section className="edge-section" aria-labelledby="incoming-edges-heading">
                <h4 id="incoming-edges-heading">Moves into this position</h4>
                {incomingMoves.length > 0 ? incomingMoves.map(({ sourcePosition, move }) => (
                  <div className="edge-entry" key={`${sourcePosition.id}-${move.uci}`}>
                    <span className="edge-move">{move.san}</span>
                    {move.comment && <span className="move-comment">{move.comment}</span>}
                    <button type="button" onClick={() => handleMoveClick(sourcePosition.id)}>
                      From position
                    </button>
                  </div>
                )) : <p className="placeholder-text">No moves lead into this position.</p>}
              </section>

              <section className="edge-section" aria-labelledby="outgoing-edges-heading">
                <h4 id="outgoing-edges-heading">Moves out of this position</h4>
                {currentPosition.moves.length > 0 ? currentPosition.moves.map(move => (
                  <div className="edge-entry" key={`${currentPositionId}-${move.uci}`}>
                    <button
                      type="button"
                      className="edge-move"
                      onClick={() => handleMoveClick(move.targetPositionId)}
                    >
                      {move.san}
                    </button>
                    {move.isMainLine && <span className="edge-main-line">Main line</span>}
                    {move.comment && <span className="move-comment">{move.comment}</span>}
                  </div>
                )) : <p className="placeholder-text">No moves lead out of this position.</p>}
              </section>
            </div>
          )}
        </div>
      </div>

      {!state.preferences.lockWindowResizing && (
        <div className="resize-handle" onMouseDown={handleResizeStart} title="Drag to resize" />
      )}
    </div>
  )
}

export default MoveExplorer
