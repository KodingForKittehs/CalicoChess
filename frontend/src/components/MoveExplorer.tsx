import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useAppState } from '../contexts/useAppState'
import { useConfirmationDialog } from '../contexts/useConfirmationDialog'
import {
  getMoveSubtreeTagIds,
  getPositionIdsToDelete,
  INITIAL_POSITION_ID,
  positionIdFromFen
} from '../utils/appState'
import type { PositionMove, PositionNode } from '../utils/appState'
import {
  formatEvaluationScore,
  getPropagatedEvaluationResult,
  parseEvaluationScore
} from '../utils/evaluation'
import {
  logPerformanceMetric,
  performanceMetricsEnabled
} from '../utils/performanceMetrics'
import './MoveExplorer.css'

type MoveTagRemovalTarget = {
  sourcePositionId: string
  uci: string
  san: string
  tagId: string
  tagName: string
}

const MoveExplorer: React.FC = () => {
  const [activeView, setActiveView] = useState<'moves' | 'details'>('moves')
  const [tagEditorTarget, setTagEditorTarget] = useState<
    | { kind: 'position'; positionId: string }
    | { kind: 'move'; sourcePositionId: string; targetPositionId: string; uci: string; san: string }
    | null
  >(null)
  const [moveTagRemovalTarget, setMoveTagRemovalTarget] = useState<MoveTagRemovalTarget | null>(null)
  const [isUpdatingMoveTagSubtree, setIsUpdatingMoveTagSubtree] = useState(false)
  const [subtreeTagOperation, setSubtreeTagOperation] = useState<'replace' | 'delete'>('replace')
  const [migrationSourceTagId, setMigrationSourceTagId] = useState('')
  const [migrationDestinationTagId, setMigrationDestinationTagId] = useState('')
  const [isEditingComment, setIsEditingComment] = useState(false)
  const [draftPositionComment, setDraftPositionComment] = useState('')
  const [isEditingEvaluation, setIsEditingEvaluation] = useState(false)
  const [draftPositionEvaluation, setDraftPositionEvaluation] = useState('')
  const [evaluationError, setEvaluationError] = useState<string | null>(null)
  const [draftMoveComment, setDraftMoveComment] = useState('')
  const [copyFenStatus, setCopyFenStatus] = useState<'copied' | 'error' | null>(null)
  const [fenSearch, setFenSearch] = useState('')
  const [fenSearchStatus, setFenSearchStatus] = useState<string | null>(null)
  const [isFenEditing, setIsFenEditing] = useState(false)
  const [draggedMoveUci, setDraggedMoveUci] = useState<string | null>(null)
  const [previewMoves, setPreviewMoves] = useState<PositionMove[] | null>(null)
  const {
    currentTheme,
    state,
    navigateToPosition,
    deletePosition,
    togglePositionTag,
    toggleMoveTag,
    migrateMoveTagSubtree,
    deleteMoveTagSubtree: deleteMoveTagSubtreeFromState,
    reorderMoves,
    updatePositionComment,
    updatePositionEvaluation,
    updateMoveComment,
    toggleMoveTreeNodeCollapsed,
    collapseMoveTreeExceptCurrentPosition
  } = useAppState()
  const { confirm } = useConfirmationDialog()
  const height = state.preferences.moveExplorerHeight
  const moveTreeScrollRef = useRef<HTMLDivElement>(null)
  const outgoingMovesRef = useRef<HTMLDivElement>(null)
  const previousMoveRectsRef = useRef<Map<string, DOMRect> | null>(null)
  const lastPreviewTargetUciRef = useRef<string | null>(null)
  const draggedMoveUciRef = useRef<string | null>(null)

  const scrollMoveIntoView = useCallback((move: HTMLElement) => {
    const scrollContainer = moveTreeScrollRef.current
    if (!scrollContainer) return

    const containerRect = scrollContainer.getBoundingClientRect()
    const moveRect = move.getBoundingClientRect()
    const centeredTop = scrollContainer.scrollTop +
      moveRect.top +
      moveRect.height / 2 -
      containerRect.top -
      scrollContainer.clientHeight / 2
    const maxScrollTop = scrollContainer.scrollHeight - scrollContainer.clientHeight

    const top = Math.max(0, Math.min(centeredTop, maxScrollTop))
    if (typeof scrollContainer.scrollTo === 'function') {
      scrollContainer.scrollTo({ top, behavior: 'smooth' })
    } else {
      scrollContainer.scrollTop = top
    }
  }, [])

  const currentPositionId = state.currentPositionId
  const currentPosition = state.positions[currentPositionId]
  const manualEvaluationScore = parseEvaluationScore(currentPosition?.evaluation)
  const propagatedEvaluation = currentPosition
    ? getPropagatedEvaluationResult(currentPositionId, state.positions)
    : undefined
  const currentPositionTagIds = state.positionTags[currentPositionId] || []
  const currentPositionTags = state.tags.filter(tag => currentPositionTagIds.includes(tag.id))
  const tagEditorTagIds = tagEditorTarget?.kind === 'position'
    ? state.positionTags[tagEditorTarget.positionId] || []
    : tagEditorTarget?.kind === 'move'
      ? state.moveTags[tagEditorTarget.sourcePositionId]?.[tagEditorTarget.uci] || []
      : []
  const subtreeTagIds = useMemo(() => {
    if (tagEditorTarget?.kind !== 'move') return []
    return getMoveSubtreeTagIds(
      state,
      tagEditorTarget.sourcePositionId,
      tagEditorTarget.uci
    )
  }, [state, tagEditorTarget])
  const migrationSourceTags = state.tags.filter(tag => subtreeTagIds.includes(tag.id))
  const migrationDestinationTags = state.tags.filter(tag => tag.id !== migrationSourceTagId)
  const savedMoveComment = tagEditorTarget?.kind === 'move'
    ? state.positions[tagEditorTarget.sourcePositionId]?.moves
      .find(move => move.uci === tagEditorTarget.uci)?.comment || ''
    : ''
  const isMoveCommentChanged = draftMoveComment.trim() !== savedMoveComment.trim()
  const [previousPositionId, setPreviousPositionId] = useState(currentPositionId)
  if (previousPositionId !== currentPositionId) {
    setPreviousPositionId(currentPositionId)
    setIsEditingComment(false)
    setIsEditingEvaluation(false)
    setEvaluationError(null)
  }
  const incomingMovesByTarget = useMemo(() => {
    const incomingByTarget = new Map<
      string,
      Array<{ sourcePosition: PositionNode; move: PositionMove }>
    >()
    if (activeView !== 'details') return incomingByTarget

    for (const sourcePosition of Object.values(state.positions)) {
      for (const move of sourcePosition.moves) {
        const incoming = incomingByTarget.get(move.targetPositionId) || []
        incoming.push({ sourcePosition, move })
        incomingByTarget.set(move.targetPositionId, incoming)
      }
    }
    return incomingByTarget
  }, [activeView, state.positions])
  const incomingMoves = incomingMovesByTarget.get(currentPositionId) || []

  useLayoutEffect(() => {
    const previousRects = previousMoveRectsRef.current
    if (!previousRects) return
    previousMoveRectsRef.current = null

    const entries = Array.from(
      outgoingMovesRef.current?.querySelectorAll<HTMLElement>('.reorderable-edge-entry') || []
    )
    entries.forEach(entry => {
      const uci = entry.dataset.moveUci
      const previousRect = uci ? previousRects.get(uci) : undefined
      if (!previousRect) return

      const currentRect = entry.getBoundingClientRect()
      const deltaX = previousRect.left - currentRect.left
      const deltaY = previousRect.top - currentRect.top
      if (deltaX === 0 && deltaY === 0) return

      entry.style.transition = 'none'
      entry.style.transform = `translate(${deltaX}px, ${deltaY}px)`
    })
    if (entries.length > 0) void entries[0].offsetHeight

    const frame = window.requestAnimationFrame(() => {
      entries.forEach(entry => {
        entry.style.transition = ''
        entry.style.transform = ''
      })
    })
    return () => {
      window.cancelAnimationFrame(frame)
      entries.forEach(entry => {
        entry.style.transition = ''
        entry.style.transform = ''
      })
    }
  }, [previewMoves])

  useEffect(() => {
    if (activeView !== 'moves') return
    const currentMove = Array.from(
      moveTreeScrollRef.current?.querySelectorAll<HTMLButtonElement>('.pgn-tree-move') || []
    ).find(move => move.dataset.positionId === currentPositionId)
    if (currentMove) scrollMoveIntoView(currentMove)
  }, [activeView, currentPositionId, scrollMoveIntoView, state.positions])

  const handleMoveClick = (targetNodeId: string) => {
    navigateToPosition(targetNodeId)
  }

  const handleFenSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    let targetPositionId: string
    try {
      const targetPositionIdentity = positionIdFromFen(fenSearch)
      const targetPosition = Object.values(state.positions).find(
        position => positionIdFromFen(position.fen) === targetPositionIdentity
      )
      if (!targetPosition) {
        setFenSearchStatus('No position in the move tree matches that FEN.')
        return
      }

      targetPositionId = targetPosition.id
    } catch {
      setFenSearchStatus('Enter a FEN with at least four fields.')
      return
    }

    navigateToPosition(targetPositionId)
    setIsFenEditing(false)
  }

  const handleMoveDragStart = (
    event: React.DragEvent<HTMLDivElement>,
    move: PositionMove
  ) => {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', move.uci)
    setDraggedMoveUci(move.uci)
    setPreviewMoves(currentPosition.moves)
    lastPreviewTargetUciRef.current = null
    draggedMoveUciRef.current = move.uci
  }

  const handleMoveDragOver = (
    event: React.DragEvent<HTMLDivElement>,
    targetUci: string
  ) => {
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    const draggedUci = draggedMoveUciRef.current
    if (lastPreviewTargetUciRef.current === targetUci) return
    lastPreviewTargetUciRef.current = targetUci
    const moves = previewMoves || currentPosition.moves
    const draggedIndex = moves.findIndex(move => move.uci === draggedUci)
    const targetIndex = moves.findIndex(move => move.uci === targetUci)
    if (draggedIndex < 0 || targetIndex < 0 || draggedIndex === targetIndex) return

    previousMoveRectsRef.current = new Map(
      Array.from(
        outgoingMovesRef.current?.querySelectorAll<HTMLElement>('.reorderable-edge-entry') || []
      ).flatMap(entry => {
        const uci = entry.dataset.moveUci
        return uci ? [[uci, entry.getBoundingClientRect()]] : []
      })
    )
    const reorderedMoves = [...moves]
    const [draggedMove] = reorderedMoves.splice(draggedIndex, 1)
    reorderedMoves.splice(targetIndex, 0, draggedMove)
    setPreviewMoves(reorderedMoves)
  }

  const handleMoveDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    if (previewMoves) {
      reorderMoves(currentPositionId, previewMoves.map(move => move.uci))
    }
    setDraggedMoveUci(null)
    setPreviewMoves(null)
    previousMoveRectsRef.current = null
    lastPreviewTargetUciRef.current = null
    draggedMoveUciRef.current = null
  }

  const handleMoveDragEnd = () => {
    setDraggedMoveUci(null)
    setPreviewMoves(null)
    previousMoveRectsRef.current = null
    lastPreviewTargetUciRef.current = null
    draggedMoveUciRef.current = null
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

  const openMoveTagSubtreeUpdate = () => {
    if (tagEditorTarget?.kind !== 'move') return
    const sourceTagId = migrationSourceTags[0]?.id || ''
    const destinationTagId = state.tags.find(tag => tag.id !== sourceTagId)?.id || ''
    setMigrationSourceTagId(sourceTagId)
    setMigrationDestinationTagId(destinationTagId)
    setSubtreeTagOperation('replace')
    setIsUpdatingMoveTagSubtree(true)
  }

  const applyMoveTagSubtreeUpdate = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (tagEditorTarget?.kind !== 'move') return
    const tag = state.tags.find(item => item.id === migrationSourceTagId)
    if (!tag) return

    if (subtreeTagOperation === 'delete') {
      const confirmed = await confirm({
        title: 'Delete tag from subtree?',
        message: `Remove “${tag.name}” from this move and all reachable positions and moves, including shared positions that may appear elsewhere.`,
        confirmLabel: 'Delete tag from subtree',
        destructive: true
      })
      if (!confirmed) return
      deleteMoveTagSubtreeFromState(
        tagEditorTarget.sourcePositionId,
        tagEditorTarget.uci,
        migrationSourceTagId
      )
    } else {
      migrateMoveTagSubtree(
        tagEditorTarget.sourcePositionId,
        tagEditorTarget.uci,
        migrationSourceTagId,
        migrationDestinationTagId
      )
    }

    setTagEditorTarget(null)
    setIsUpdatingMoveTagSubtree(false)
  }

  const openTagEditor = () => {
    setIsUpdatingMoveTagSubtree(false)
    setTagEditorTarget({ kind: 'position', positionId: currentPositionId })
  }

  const showMoveTagEditor = (
    sourcePositionId: string,
    move: PositionMove
  ) => {
    setDraftMoveComment(move.comment || '')
    setIsUpdatingMoveTagSubtree(false)
    setTagEditorTarget({
      kind: 'move',
      sourcePositionId,
      targetPositionId: move.targetPositionId,
      uci: move.uci,
      san: move.san
    })
  }

  const openMoveTagEditor = (
    event: React.MouseEvent<HTMLButtonElement>,
    sourcePositionId: string,
    move: PositionMove
  ) => {
    event.preventDefault()
    showMoveTagEditor(sourcePositionId, move)
  }

  const toggleTagEditorTag = (tagId: string) => {
    if (tagEditorTarget?.kind === 'position') {
      togglePositionTag(tagEditorTarget.positionId, tagId)
    } else if (tagEditorTarget?.kind === 'move') {
      toggleMoveTag(tagEditorTarget.sourcePositionId, tagEditorTarget.uci, tagId)
    }
  }

  const openMoveTagRemovalDialog = (
    sourcePositionId: string,
    move: PositionMove,
    tagId: string,
    tagName: string
  ) => {
    setMoveTagRemovalTarget({ sourcePositionId, uci: move.uci, san: move.san, tagId, tagName })
  }

  const handleMoveTagContextMenu = (
    event: React.MouseEvent<HTMLButtonElement>,
    sourcePositionId: string,
    move: PositionMove,
    tagId: string,
    tagName: string
  ) => {
    event.preventDefault()
    openMoveTagRemovalDialog(sourcePositionId, move, tagId, tagName)
  }

  const removeMoveTag = (target: MoveTagRemovalTarget) => {
    toggleMoveTag(target.sourcePositionId, target.uci, target.tagId)
    setMoveTagRemovalTarget(null)
  }

  const openCommentEditor = (comment: string) => {
    setDraftPositionComment(comment)
    setIsEditingComment(true)
  }

  const savePositionComment = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    updatePositionComment(currentPositionId, draftPositionComment)
    setIsEditingComment(false)
  }

  const openEvaluationEditor = () => {
    const score = parseEvaluationScore(currentPosition?.evaluation)
    setDraftPositionEvaluation(score === undefined ? '' : String(score))
    setEvaluationError(null)
    setIsEditingEvaluation(true)
  }

  const savePositionEvaluation = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmedEvaluation = draftPositionEvaluation.trim()
    if (!trimmedEvaluation) {
      updatePositionEvaluation(currentPositionId, null)
      setEvaluationError(null)
      setIsEditingEvaluation(false)
      return
    }

    const evaluation = parseEvaluationScore(trimmedEvaluation)
    if (evaluation === undefined) {
      setEvaluationError('Enter a numeric evaluation, such as +0.5 or -1.2.')
      return
    }

    updatePositionEvaluation(currentPositionId, evaluation)
    setEvaluationError(null)
    setIsEditingEvaluation(false)
  }

  const saveMoveComment = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (tagEditorTarget?.kind !== 'move') return
    updateMoveComment(tagEditorTarget.sourcePositionId, tagEditorTarget.uci, draftMoveComment)
    setDraftMoveComment(draftMoveComment.trim())
  }

  const handleDeletePosition = async (positionId = currentPositionId) => {
    const positionIdsToDelete = getPositionIdsToDelete(state.positions, positionId)
    if (positionIdsToDelete.length === 0) return

    const count = positionIdsToDelete.length
    const confirmed = await confirm({
      title: 'Delete position?',
      message: `This will delete ${count} position${count === 1 ? '' : 's'} in total, including any positions orphaned by the deletion.`,
      confirmLabel: 'Delete position',
      destructive: true
    })
    if (confirmed) {
      setTagEditorTarget(null)
      deletePosition(positionId)
    }
  }

  const displayedPositionIds = new Set([INITIAL_POSITION_ID])

  const renderLine = (
    sourcePositionId: string,
    firstMove: PositionMove,
    visitedPositionIds: Set<string>,
    lineKey: string
  ): React.ReactNode => {
    let sourcePosition: PositionNode | undefined = state.positions[sourcePositionId]
    let move: PositionMove | undefined = firstMove
    const visited = new Set(visitedPositionIds)
    const lineMoves: Array<{
      sourcePosition: PositionNode
      move: PositionMove
      targetPosition?: PositionNode
      closesCycle: boolean
      isTransposition: boolean
    }> = []
    let branchSourceId = ''
    let branchMoves: PositionMove[] = []

    while (sourcePosition && move) {
      const targetPosition: PositionNode | undefined = state.positions[move.targetPositionId]
      const closesCycle = Boolean(targetPosition && visited.has(targetPosition.id))
      const isTransposition = Boolean(
        targetPosition && displayedPositionIds.has(targetPosition.id) && !closesCycle
      )
      lineMoves.push({ sourcePosition, move, targetPosition, closesCycle, isTransposition })

      if (!targetPosition) break
      if (closesCycle || isTransposition) {
        break
      }

      visited.add(targetPosition.id)
      displayedPositionIds.add(targetPosition.id)
      const continuations: PositionMove[] = targetPosition.moves.filter(
        nextMove => state.positions[nextMove.targetPositionId]
      )
      if (continuations.length > 1) {
        branchSourceId = targetPosition.id
        branchMoves = continuations
        break
      }
      if (continuations.length === 0) break

      sourcePosition = targetPosition
      move = continuations[0]
    }

    const hasBranches = branchMoves.length > 1
    const isExpanded = !state.collapsedMoveTreeNodes.includes(branchSourceId)
    const lastMove = lineMoves[lineMoves.length - 1]?.move

    return (
      <div
        key={lineKey}
        className="pgn-tree-line"
        role="treeitem"
        aria-expanded={hasBranches ? isExpanded : undefined}
      >
        <div className="pgn-tree-row">
          {hasBranches ? (
            <button
              type="button"
              className="pgn-tree-toggle"
              aria-label={`${isExpanded ? 'Collapse' : 'Expand'} variations after ${lastMove?.san || 'move'}`}
              aria-expanded={isExpanded}
              onClick={() => toggleMoveTreeNodeCollapsed(branchSourceId)}
            >
              {isExpanded ? '−' : '+'}
            </button>
          ) : <span className="pgn-tree-toggle-spacer" aria-hidden="true" />}
          <div className="pgn-tree-sequence">
            {lineMoves.map(({ sourcePosition: source, move: lineMove, targetPosition, closesCycle, isTransposition }, index) => {
              const isWhiteToMove = source.fen.split(' ')[1] === 'w'
              const moveNumber = source.fen.split(' ')[5] || '1'
              const numberLabel = isWhiteToMove
                ? `${moveNumber}.`
                : index === 0 ? `${moveNumber}...` : ''
              const targetId = lineMove.targetPositionId
              const isCurrent = targetId === currentPositionId
              const targetSide = targetPosition?.fen.split(' ')[1] === 'w' ? 'White' : 'Black'
              const targetTagIds = state.positionTags[targetId] || []
              const visibleTags = state.tags.filter(tag =>
                tag.showInMoveTree === true && targetTagIds.includes(tag.id)
              )
              const moveTagIds = state.moveTags[source.id]?.[lineMove.uci] || []
              const moveTags = state.tags.filter(tag => moveTagIds.includes(tag.id))
              const visibleMoveTags = moveTags.filter(tag => tag.showInMoveTree === true)
              const positionDescription = closesCycle
                ? 'returns to an earlier position'
                : isTransposition
                  ? 'transposes to a position already shown'
                  : `position after ${lineMove.san}`

              return (
                <span className="pgn-tree-token" key={`${source.id}-${lineMove.uci}-${index}`}>
                  {numberLabel && <span className="pgn-tree-number">{numberLabel}</span>}
                  <button
                    type="button"
                    className={`pgn-tree-move ${isCurrent ? 'current-position' : ''}`}
                    aria-label={`Move ${lineMove.san}; ${positionDescription}${isTransposition ? '' : `, ${targetSide} to move`}`}
                    data-position-id={targetId}
                    title="Click to navigate"
                    onClick={() => handleMoveClick(targetId)}
                    onKeyDown={event => {
                      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
                      event.preventDefault()
                      const currentLine = event.currentTarget.closest('.pgn-tree-line')
                      if (!currentLine) return

                      const siblingLines = Array.from(currentLine.parentElement?.children || [])
                        .filter(element => element.classList.contains('pgn-tree-line'))
                      const currentIndex = siblingLines.indexOf(currentLine)
                      const nextLine = siblingLines[currentIndex + (event.key === 'ArrowDown' ? 1 : -1)]
                      let nextMove = nextLine?.querySelector<HTMLButtonElement>('.pgn-tree-move')
                      if (!nextMove && event.key === 'ArrowDown') {
                        const childGroup = Array.from(currentLine.children)
                          .find(element => element.classList.contains('pgn-tree-children'))
                        const firstChildLine = Array.from(childGroup?.children || [])
                          .find(element => element.classList.contains('pgn-tree-line'))
                        nextMove = firstChildLine?.querySelector<HTMLButtonElement>('.pgn-tree-move') ?? null
                      } else if (!nextMove && event.key === 'ArrowUp') {
                        const parentGroup = currentLine.parentElement
                        const parentLine = parentGroup?.classList.contains('pgn-tree-children')
                          ? parentGroup.parentElement
                          : null
                        const parentMoves = parentLine
                          ?.querySelector('.pgn-tree-row')
                          ?.querySelectorAll<HTMLButtonElement>('.pgn-tree-move')
                        nextMove = parentMoves?.[parentMoves.length - 1] ?? null
                      }
                      if (!nextMove) return

                      nextMove.focus({ preventScroll: true })
                      scrollMoveIntoView(nextMove)
                      const nextPositionId = nextMove.dataset.positionId
                      if (nextPositionId) handleMoveClick(nextPositionId)
                    }}
                    onContextMenu={event => openMoveTagEditor(event, source.id, lineMove)}
                    style={{ color: isCurrent ? currentTheme.accent : currentTheme.foreground }}
                  >
                    {lineMove.san}
                  </button>
                  {(targetPosition?.comment || lineMove.comment) && (
                    <button
                      type="button"
                      className="pgn-tree-comment-indicator"
                      aria-label={
                        lineMove.comment && targetPosition?.comment
                          ? `View comments for move ${lineMove.san} and position after ${lineMove.san}`
                          : lineMove.comment
                            ? `Edit comment for move ${lineMove.san}`
                            : `View comment for position after ${lineMove.san}`
                      }
                      title={
                        lineMove.comment && targetPosition?.comment
                          ? `Move comment: ${lineMove.comment}\nPosition comment: ${targetPosition.comment}`
                          : lineMove.comment || targetPosition?.comment
                      }
                      onClick={() => {
                        if (lineMove.comment && !targetPosition?.comment) {
                          showMoveTagEditor(source.id, lineMove)
                          return
                        }
                        handleMoveClick(targetId)
                        setActiveView('details')
                      }}
                    >
                      <svg viewBox="0 0 16 16" aria-hidden="true">
                        <path d="M2 3.5A1.5 1.5 0 0 1 3.5 2h9A1.5 1.5 0 0 1 14 3.5v6a1.5 1.5 0 0 1-1.5 1.5H7l-3.5 3v-3H3.5A1.5 1.5 0 0 1 2 9.5v-6Z" />
                      </svg>
                    </button>
                  )}
                  {moveTagIds.length > 0 && (
                    <button
                      type="button"
                      className="pgn-tree-move-tag-indicator"
                      aria-label={`Edit tags for move ${lineMove.san}`}
                      title={`Tags: ${moveTags.map(tag => tag.name).join(', ')}`}
                      style={{ color: currentTheme.accent }}
                      onClick={event => openMoveTagEditor(event, source.id, lineMove)}
                    >
                      <svg viewBox="0 0 16 16" aria-hidden="true">
                        <path d="M2 3h6l6 5-6 5-6-5V3Z" />
                        <circle cx="5" cy="6" r="0.8" />
                      </svg>
                    </button>
                  )}
                  {isTransposition && (
                    <button
                      type="button"
                      className="pgn-tree-reference"
                      aria-label={`Jump to existing position after ${lineMove.san}`}
                      title="This position is already shown. Jump to its existing occurrence."
                      onClick={() => handleMoveClick(targetId)}
                    >
                      ↗
                    </button>
                  )}
                  {visibleTags.map(tag => (
                    <button
                      type="button"
                      key={tag.id}
                      className="pgn-tree-tag"
                      aria-label={`Navigate to position tagged ${tag.name}`}
                      title={`Navigate to position tagged ${tag.name}`}
                      style={{ backgroundColor: currentTheme.accent }}
                      onClick={() => handleMoveClick(targetId)}
                    >
                      {tag.name}
                    </button>
                  ))}
                  {visibleMoveTags.map(tag => (
                    <button
                      type="button"
                      key={tag.id}
                      className="pgn-tree-tag pgn-tree-move-tag"
                      aria-label={`Remove tag ${tag.name} from move ${lineMove.san}`}
                      title={`Move tagged ${tag.name}`}
                      style={{ backgroundColor: currentTheme.accent }}
                      onClick={() => openMoveTagRemovalDialog(source.id, lineMove, tag.id, tag.name)}
                      onContextMenu={event => handleMoveTagContextMenu(
                        event,
                        source.id,
                        lineMove,
                        tag.id,
                        tag.name
                      )}
                    >
                      {tag.name}
                    </button>
                  ))}
                  {closesCycle && (
                    <span
                      className="pgn-tree-cycle"
                      title={targetId === INITIAL_POSITION_ID ? 'Returns to the starting position' : 'Returns to an earlier position'}
                    >
                      (cycle)
                    </span>
                  )}
                </span>
              )
            })}
          </div>
        </div>
        {hasBranches && isExpanded && branchSourceId && (
          <div className="pgn-tree-children" role="group">
            {branchMoves.map(branchMove => renderLine(
              branchSourceId,
              branchMove,
              visited,
              `${lineKey}/${branchSourceId}:${branchMove.uci}`
            ))}
          </div>
        )}
      </div>
    )
  }

  const rootMoves = (state.positions[INITIAL_POSITION_ID]?.moves || [])
    .filter(move => state.positions[move.targetPositionId])

  return (
    <React.Profiler
      id="MoveExplorer"
      onRender={(_, phase, actualDuration, baseDuration) => {
        if (!performanceMetricsEnabled() || activeView !== 'moves') return
        logPerformanceMetric('move-tree-render', {
          phase,
          graphPositions: Object.keys(state.positions).length,
          renderedRows: moveTreeScrollRef.current?.querySelectorAll('.pgn-tree-line').length || 0,
          renderedMoves: moveTreeScrollRef.current?.querySelectorAll('.pgn-tree-move').length || 0,
          collapsedBranches: state.collapsedMoveTreeNodes.length,
          actualRenderMs: Number(actualDuration.toFixed(1)),
          baseRenderMs: Number(baseDuration.toFixed(1))
        })
      }}
    >
      <div
        className="move-explorer"
        style={{
          height: `${height}px`,
          backgroundColor: currentTheme.cardBackground,
          color: currentTheme.foreground
        }}
      >
      <div
        className="move-explorer-header"
        style={{
          backgroundColor: currentTheme.headerBackground,
          color: currentTheme.headerForeground
        }}
      >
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
                color: currentTheme.headerForeground,
                borderBottomColor: activeView === view ? currentTheme.accent : 'transparent'
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {activeView === 'moves' && (
        <div
          className="move-tree-header"
          style={{
            backgroundColor: currentTheme.headerBackground,
            color: currentTheme.headerForeground
          }}
        >
          {isFenEditing ? (
            <form
              className="fen-navigation-inline-form"
              onSubmit={handleFenSearch}
              onKeyDown={event => {
                if (event.key === 'Escape') {
                  event.preventDefault()
                  setIsFenEditing(false)
                }
              }}
            >
              <input
                id="fen-navigation-input"
                type="text"
                aria-label="FEN"
                autoFocus
                onFocus={event => event.currentTarget.select()}
                value={fenSearch}
                onChange={event => {
                  setFenSearch(event.target.value)
                  setFenSearchStatus(null)
                }}
                placeholder="Paste a FEN"
              />
              <button type="submit" style={{ backgroundColor: currentTheme.accent }}>
                Go to position
              </button>
              <button type="button" onClick={() => setIsFenEditing(false)}>
                Cancel
              </button>
              {fenSearchStatus && <span role="status">{fenSearchStatus}</span>}
            </form>
          ) : (
            <button
              type="button"
              className="fen-navigation-trigger"
              aria-label={`Current position FEN: ${currentPosition?.fen || ''}. Click to change or navigate.`}
              title={currentPosition?.fen || 'Current position FEN'}
              onClick={() => {
                setFenSearch(currentPosition?.fen || '')
                setFenSearchStatus(null)
                setIsFenEditing(true)
              }}
            >
              {currentPosition?.fen || ''}
            </button>
          )}
          {rootMoves.length > 0 && (
            <button
              type="button"
              className="move-tree-action"
              style={{ color: currentTheme.accent }}
              onClick={collapseMoveTreeExceptCurrentPosition}
            >
              Collapse other branches
            </button>
          )}
        </div>
      )}

      <div className={`move-explorer-content${activeView === 'moves' ? ' move-tree-content' : ''}`}>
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
                  {copyFenStatus && (
                    <span className="copy-fen-status" role="status">
                      {copyFenStatus === 'copied' ? 'FEN copied to clipboard.' : 'Unable to copy FEN.'}
                    </span>
                  )}
                </div>
                <div className="position-fen">{currentPosition.fen}</div>
                {currentPosition.comment && <div className="position-comment">{currentPosition.comment}</div>}
                {isEditingComment ? (
                  <form className="position-comment-editor" onSubmit={savePositionComment}>
                    <label htmlFor="position-comment-input">Position comment</label>
                    <textarea
                      id="position-comment-input"
                      autoFocus
                      rows={3}
                      value={draftPositionComment}
                      onChange={event => setDraftPositionComment(event.target.value)}
                      placeholder="Add a comment about this position"
                    />
                    <div className="position-comment-actions">
                      <button
                        type="submit"
                        style={{ backgroundColor: currentTheme.accent }}
                      >
                        Save comment
                      </button>
                      <button type="button" onClick={() => setIsEditingComment(false)}>
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <button
                    type="button"
                    className="edit-position-comment"
                    onClick={() => openCommentEditor(currentPosition.comment || '')}
                    style={{ color: currentTheme.accent }}
                  >
                    {currentPosition.comment ? 'Edit comment' : 'Add comment'}
                  </button>
                )}
                {currentPosition.evaluation && (
                  <div className="position-evaluation">
                    Manual evaluation: {manualEvaluationScore === undefined
                      ? currentPosition.evaluation
                      : formatEvaluationScore(manualEvaluationScore)}
                  </div>
                )}
                {propagatedEvaluation !== undefined && (
                  <div className="position-evaluation">
                    Calculated evaluation: {formatEvaluationScore(propagatedEvaluation.score)}
                    {' '}
                    <button
                      type="button"
                      className="evaluation-source-link"
                      onClick={() => navigateToPosition(propagatedEvaluation.sourcePositionId)}
                      style={{ color: currentTheme.accent }}
                    >
                      View source position
                    </button>
                  </div>
                )}
                {isEditingEvaluation ? (
                  <form className="position-evaluation-editor" onSubmit={savePositionEvaluation}>
                    <label htmlFor="position-evaluation-input">Manual evaluation (pawns)</label>
                    <div className="position-evaluation-help">
                      Positive values favor White; negative values favor Black.
                    </div>
                    <input
                      id="position-evaluation-input"
                      type="text"
                      inputMode="decimal"
                      autoFocus
                      value={draftPositionEvaluation}
                      onChange={event => {
                        setDraftPositionEvaluation(event.target.value)
                        setEvaluationError(null)
                      }}
                      placeholder="+0.5 or -1.2"
                    />
                    {evaluationError && <div role="alert">{evaluationError}</div>}
                    <div className="position-comment-actions">
                      <button type="submit" style={{ backgroundColor: currentTheme.accent }}>
                        Save evaluation
                      </button>
                      <button type="button" onClick={() => setIsEditingEvaluation(false)}>
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <button
                    type="button"
                    className="edit-position-evaluation"
                    onClick={openEvaluationEditor}
                    style={{ color: currentTheme.accent }}
                  >
                    {currentPosition.evaluation ? 'Edit manual evaluation' : 'Add evaluation'}
                  </button>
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
                {currentPositionId !== INITIAL_POSITION_ID && (
                  <button
                    type="button"
                    className="delete-position-button"
                    onClick={() => handleDeletePosition()}
                  >
                    Delete position
                  </button>
                )}
              </div>
              <div className="position-edges">
                <section className="edge-section" aria-labelledby="incoming-edges-heading">
                  <h4 id="incoming-edges-heading">Moves into this position</h4>
                  {incomingMoves.length > 0 ? (
                    <div className="edge-moves">
                      {incomingMoves.map(({ sourcePosition, move }) => (
                        <div className="edge-entry" key={`${sourcePosition.id}-${move.uci}`}>
                          <span className="edge-move-group">
                            <button
                              type="button"
                              className="edge-move"
                              onClick={() => handleMoveClick(sourcePosition.id)}
                              onContextMenu={event => openMoveTagEditor(event, sourcePosition.id, move)}
                            >
                              {move.san}
                            </button>
                            {move.comment && (
                              <button
                                type="button"
                                className="pgn-tree-move-comment-indicator"
                                aria-label={`Edit comment for move ${move.san}`}
                                title={move.comment}
                                onClick={() => showMoveTagEditor(sourcePosition.id, move)}
                              >
                                <svg viewBox="0 0 16 16" aria-hidden="true">
                                  <path d="M2 3.5A1.5 1.5 0 0 1 3.5 2h9A1.5 1.5 0 0 1 14 3.5v6a1.5 1.5 0 0 1-1.5 1.5H7l-3.5 3v-3H3.5A1.5 1.5 0 0 1 2 9.5v-6Z" />
                                </svg>
                              </button>
                            )}
                            {(state.moveTags[sourcePosition.id]?.[move.uci] || []).map(tagId => {
                              const tag = state.tags.find(item => item.id === tagId)
                              return tag ? (
                                <button
                                  key={tag.id}
                                  type="button"
                                  className="edge-move-tag"
                                  aria-label={`Remove tag ${tag.name} from move ${move.san}`}
                                  style={{ backgroundColor: currentTheme.accent, color: '#ffffff' }}
                                  onClick={() => openMoveTagRemovalDialog(sourcePosition.id, move, tag.id, tag.name)}
                                  onContextMenu={event => handleMoveTagContextMenu(
                                    event,
                                    sourcePosition.id,
                                    move,
                                    tag.id,
                                    tag.name
                                  )}
                                >
                                  {tag.name}
                                </button>
                              ) : null
                            })}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : <p className="placeholder-text">No moves lead into this position.</p>}
                </section>

                <section className="edge-section" aria-labelledby="outgoing-edges-heading">
                  <h4 id="outgoing-edges-heading">Moves out of this position</h4>
                  {currentPosition.moves.length > 0 ? (
                    <div className="edge-moves" ref={outgoingMovesRef}>
                      {(previewMoves || currentPosition.moves).map(move => (
                        <div
                          className={`edge-entry reorderable-edge-entry ${draggedMoveUci === move.uci ? 'is-dragged' : ''}`}
                          key={`${currentPositionId}-${move.uci}`}
                          data-move-uci={move.uci}
                          draggable
                          title="Drag to reorder moves"
                          onDragStart={event => handleMoveDragStart(event, move)}
                          onDragOver={event => handleMoveDragOver(event, move.uci)}
                          onDrop={handleMoveDrop}
                          onDragEnd={handleMoveDragEnd}
                        >
                          <span className="edge-move-group">
                            <button
                              type="button"
                              className="edge-move"
                              onClick={() => handleMoveClick(move.targetPositionId)}
                              onContextMenu={event => openMoveTagEditor(event, currentPositionId, move)}
                            >
                              {move.san}
                            </button>
                            {move.comment && (
                              <button
                                type="button"
                                className="pgn-tree-move-comment-indicator"
                                aria-label={`Edit comment for move ${move.san}`}
                                title={move.comment}
                                onClick={() => showMoveTagEditor(currentPositionId, move)}
                              >
                                <svg viewBox="0 0 16 16" aria-hidden="true">
                                  <path d="M2 3.5A1.5 1.5 0 0 1 3.5 2h9A1.5 1.5 0 0 1 14 3.5v6a1.5 1.5 0 0 1-1.5 1.5H7l-3.5 3v-3H3.5A1.5 1.5 0 0 1 2 9.5v-6Z" />
                                </svg>
                              </button>
                            )}
                            {(state.moveTags[currentPositionId]?.[move.uci] || []).map(tagId => {
                              const tag = state.tags.find(item => item.id === tagId)
                              return tag ? (
                                <button
                                  key={tag.id}
                                  type="button"
                                  className="edge-move-tag"
                                  aria-label={`Remove tag ${tag.name} from move ${move.san}`}
                                  style={{ backgroundColor: currentTheme.accent, color: '#ffffff' }}
                                  onClick={() => openMoveTagRemovalDialog(currentPositionId, move, tag.id, tag.name)}
                                  onContextMenu={event => handleMoveTagContextMenu(
                                    event,
                                    currentPositionId,
                                    move,
                                    tag.id,
                                    tag.name
                                  )}
                                >
                                  {tag.name}
                                </button>
                              ) : null
                            })}
                          </span>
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
              {rootMoves.length > 0 ? (
                <>
                  <div className="pgn-tree-scroll" ref={moveTreeScrollRef}>
                    <div className="pgn-tree" role="tree" aria-label="Move variations">
                      {rootMoves.map((move, index) => renderLine(
                        INITIAL_POSITION_ID,
                        move,
                        new Set([INITIAL_POSITION_ID]),
                        `root:${move.uci}:${index}`
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <p className="placeholder-text" style={{ color: currentTheme.foreground }}>
                  No moves yet. Make a move on the board to grow the shared graph.
                </p>
              )}
            </div>
          )}

        </div>
      </div>

      {tagEditorTarget && !isUpdatingMoveTagSubtree && (
        <div className="position-tag-editor-overlay">
          <section
            className="position-tag-editor"
            style={{ backgroundColor: currentTheme.cardBackground, color: currentTheme.foreground }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="move-tag-editor-title"
          >
            <header
              className="position-tag-editor-header"
              style={{
                backgroundColor: currentTheme.headerBackground,
                color: currentTheme.headerForeground
              }}
            >
              <h2 id="move-tag-editor-title">
                Edit {tagEditorTarget.kind === 'position' ? 'position' : `move ${tagEditorTarget.san}`} tags
              </h2>
              <button
                type="button"
                onClick={() => setTagEditorTarget(null)}
                aria-label="Close tag editor"
              >
                ×
              </button>
            </header>
            <div className="position-tag-editor-content">
              <p>
                Select any tags to assign to this {tagEditorTarget.kind === 'position' ? 'position' : 'move'}.
              </p>
              {tagEditorTarget.kind === 'move' && (
                <div className="move-tag-migration">
                  <div className="move-tag-subtree-actions">
                    <button type="button" onClick={openMoveTagSubtreeUpdate}>
                      Update subtree tags
                    </button>
                  </div>
                </div>
              )}
              {state.tags.length ? (
                <div className="position-tag-options">
                  {state.tags.map(tag => {
                    const isSelected = tagEditorTagIds.includes(tag.id)
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        className="position-tag-option"
                        aria-pressed={isSelected}
                        onClick={() => toggleTagEditorTag(tag.id)}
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
              {tagEditorTarget.kind === 'move' && (
                <>
                  <form className="position-comment-editor" onSubmit={saveMoveComment}>
                    <label htmlFor="move-comment-input">Comment for move {tagEditorTarget.san}</label>
                    <textarea
                      id="move-comment-input"
                      rows={3}
                      value={draftMoveComment}
                      onChange={event => setDraftMoveComment(event.target.value)}
                      placeholder="Add a comment about this move"
                    />
                    <div className="position-comment-actions">
                      <button
                        type="submit"
                        disabled={!isMoveCommentChanged}
                        style={{ backgroundColor: isMoveCommentChanged ? currentTheme.accent : '#999999' }}
                      >
                        Save comment
                      </button>
                    </div>
                  </form>
                </>
              )}
              <div className="position-tag-editor-actions">
                <button type="button" onClick={() => setTagEditorTarget(null)}>Done</button>
                {tagEditorTarget.kind === 'move' &&
                  tagEditorTarget.targetPositionId !== INITIAL_POSITION_ID && (
                    <button
                      type="button"
                      className="delete-position-button"
                      onClick={() => handleDeletePosition(tagEditorTarget.targetPositionId)}
                    >
                      Delete position
                    </button>
                  )}
              </div>
            </div>
          </section>
        </div>
      )}

      {tagEditorTarget?.kind === 'move' && isUpdatingMoveTagSubtree && (
        <div className="position-tag-editor-overlay">
          <section
            className="position-tag-editor subtree-tag-update-dialog"
            style={{ backgroundColor: currentTheme.cardBackground, color: currentTheme.foreground }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="subtree-tag-update-title"
          >
            <header
              className="position-tag-editor-header"
              style={{
                backgroundColor: currentTheme.headerBackground,
                color: currentTheme.headerForeground
              }}
            >
              <h2 id="subtree-tag-update-title">Update subtree tags</h2>
              <button
                type="button"
                onClick={() => setIsUpdatingMoveTagSubtree(false)}
                aria-label="Close subtree tag update dialog"
              >
                ×
              </button>
            </header>
            <div className="position-tag-editor-content">
              <p>
                Update tags from move {tagEditorTarget.san} through positions and moves
                reachable from it. Shared positions are updated everywhere they occur.
              </p>
              <form className="move-tag-subtree-form" onSubmit={applyMoveTagSubtreeUpdate}>
                {migrationSourceTags.length > 0 ? (
                  <>
                    <label htmlFor="migration-source-tag">Tag to update</label>
                    <select
                      id="migration-source-tag"
                      value={migrationSourceTagId}
                      onChange={event => {
                        setMigrationSourceTagId(event.target.value)
                        if (event.target.value === migrationDestinationTagId) {
                          setMigrationDestinationTagId(
                            state.tags.find(tag => tag.id !== event.target.value)?.id || ''
                          )
                        }
                      }}
                    >
                      {migrationSourceTags.map(tag => (
                        <option key={tag.id} value={tag.id}>{tag.name}</option>
                      ))}
                    </select>
                    <label htmlFor="subtree-tag-operation">Action</label>
                    <select
                      id="subtree-tag-operation"
                      value={subtreeTagOperation}
                      onChange={event => setSubtreeTagOperation(
                        event.target.value === 'delete' ? 'delete' : 'replace'
                      )}
                    >
                      <option value="replace">Replace with another tag</option>
                      <option value="delete">Delete selected tag</option>
                    </select>
                    {subtreeTagOperation === 'replace' && (
                      migrationDestinationTags.length > 0 ? (
                        <>
                          <label htmlFor="migration-destination-tag">Replacement tag</label>
                          <select
                            id="migration-destination-tag"
                            value={migrationDestinationTagId}
                            onChange={event => setMigrationDestinationTagId(event.target.value)}
                          >
                            {migrationDestinationTags.map(tag => (
                              <option key={tag.id} value={tag.id}>{tag.name}</option>
                            ))}
                          </select>
                        </>
                      ) : <p>Create another tag before replacing.</p>
                    )}
                  </>
                ) : (
                  <p>No tags are assigned in this move's reachable subtree.</p>
                )}
                <div className="position-tag-editor-actions">
                  <button
                    type="submit"
                    disabled={!migrationSourceTagId ||
                      (subtreeTagOperation === 'replace' &&
                        (!migrationDestinationTagId || migrationDestinationTags.length === 0))}
                  >
                    Apply update
                  </button>
                  <button type="button" onClick={() => setIsUpdatingMoveTagSubtree(false)}>
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          </section>
        </div>
      )}

      {moveTagRemovalTarget && (
        <div className="position-tag-editor-overlay">
          <section
            className="position-tag-editor"
            style={{ backgroundColor: currentTheme.cardBackground, color: currentTheme.foreground }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="remove-move-tag-title"
          >
            <header
              className="position-tag-editor-header"
              style={{
                backgroundColor: currentTheme.headerBackground,
                color: currentTheme.headerForeground
              }}
            >
              <h2 id="remove-move-tag-title">Remove tag from move {moveTagRemovalTarget.san}?</h2>
            </header>
            <div className="position-tag-editor-content">
              <p>Remove “{moveTagRemovalTarget.tagName}” from this move?</p>
              <div className="position-tag-editor-actions">
                <button
                  type="button"
                  className="remove-move-tag-button"
                  onClick={() => removeMoveTag(moveTagRemovalTarget)}
                >
                  Remove tag
                </button>
                <button type="button" onClick={() => setMoveTagRemovalTarget(null)}>Cancel</button>
              </div>
            </div>
          </section>
        </div>
      )}

      </div>
    </React.Profiler>
  )
}

export default MoveExplorer
