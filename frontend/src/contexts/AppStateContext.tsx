import { useState, useEffect } from 'react'
import type { ReactNode } from 'react'
import type { AppState, PositionTag } from '../utils/appState'
import { importPgnIntoState } from '../utils/pgnImport'
import type { PgnImportResult } from '../utils/pgnImport'
import { gradePositionReview } from '../utils/study'
import type { ReviewAttempt } from '../utils/reviewSchedule'
import { AppStateContext } from './useAppState'
import { 
  loadState, 
  saveStateInBackground,
  exportState, 
  importState, 
  mergeImportedState,
  resetState, 
  getCurrentTheme, 
  THEMES,
  INITIAL_POSITION_ID,
  POSITION_HISTORY_LIMIT,
  getMoveSubtreePositionIds,
  getMoveSubtreeTagIds,
  getPositionIdsToDelete,
  positionIdFromFen,
} from '../utils/appState'

function getPathToPosition(
  positions: AppState['positions'],
  positionId: string
): string[] | null {
  const findPath = (currentId: string, visited: Set<string>): string[] | null => {
    if (currentId === positionId) return [currentId]
    if (visited.has(currentId)) return null
    visited.add(currentId)

    const currentPosition = positions[currentId]
    if (!currentPosition) return null
    for (const move of currentPosition.moves) {
      if (!positions[move.targetPositionId]) continue
      const path = findPath(move.targetPositionId, visited)
      if (path) return [currentId, ...path]
    }
    return null
  }

  return findPath(INITIAL_POSITION_ID, new Set())
}

function getExpandedCollapsedNodes(
  state: AppState,
  positionId: string
): string[] {
  const path = getPathToPosition(state.positions, positionId)
  const branchPositionIds = new Set(
    (path || []).filter(pathPositionId =>
      pathPositionId !== INITIAL_POSITION_ID &&
      state.positions[pathPositionId].moves.filter(
        move => state.positions[move.targetPositionId]
      ).length > 1
    )
  )
  return state.collapsedMoveTreeNodes.filter(
    collapsedId => !branchPositionIds.has(collapsedId)
  )
}

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(loadState)
  const currentTheme = getCurrentTheme(state)

  // Automatically sync to localStorage whenever state changes
  useEffect(() => {
    saveStateInBackground(state)
  }, [state])

  const updateLightSquareColor = (color: string) => {
    setState(prev => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        lightSquareColor: color
      }
    }))
  }

  const updateDarkSquareColor = (color: string) => {
    setState(prev => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        darkSquareColor: color
      }
    }))
  }

  const updateBoardSize = (size: number) => {
    setState(prev => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        boardSize: size
      }
    }))
  }

  const updateTheme = (themeName: string) => {
    if (!THEMES[themeName]) {
      console.error(`Theme "${themeName}" not found`)
      return
    }
    setState(prev => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        theme: themeName
      }
    }))
  }

  const updateBoardOrientation = (orientation: 'white' | 'black') => {
    setState(prev => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        boardOrientation: orientation
      }
    }))
  }

  const updateSwapBoardExplorer = (swap: boolean) => {
    setState(prev => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        swapBoardExplorer: swap
      }
    }))
  }

  const updateLockWindowResizing = (locked: boolean) => {
    setState(prev => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        lockWindowResizing: locked
      }
    }))
  }

  const updateAutoSelectFirstMove = (enabled: boolean) => {
    setState(prev => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        autoSelectFirstMove: enabled
      }
    }))
  }

  const updateStudyAutoAdvanceSeconds = (seconds: number) => {
    if (!Number.isFinite(seconds) || seconds < 0) {
      throw new RangeError('Study auto-advance delay must be a non-negative number')
    }

    setState(prev => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        studyAutoAdvanceSeconds: seconds
      }
    }))
  }

  const updateMoveExplorerDimensions = (width: number, height: number) => {
    setState(prev => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        moveExplorerWidth: width,
        moveExplorerHeight: height
      }
    }))
  }

  const toggleMoveTreeNodeCollapsed = (positionId: string) => {
    setState(prev => {
      const collapsedNodes = new Set(prev.collapsedMoveTreeNodes)
      if (collapsedNodes.has(positionId)) collapsedNodes.delete(positionId)
      else collapsedNodes.add(positionId)
      return { ...prev, collapsedMoveTreeNodes: [...collapsedNodes] }
    })
  }

  const collapseMoveTreeExceptCurrentPosition = () => {
    setState(prev => {
      const branchPositionIds = Object.values(prev.positions)
        .filter(position =>
          position.id !== INITIAL_POSITION_ID &&
          position.moves.filter(move => prev.positions[move.targetPositionId]).length > 1
        )
        .map(position => position.id)
      const currentPath = new Set(getPathToPosition(prev.positions, prev.currentPositionId) || [])
      const collapsedMoveTreeNodes = branchPositionIds.filter(
        positionId => !currentPath.has(positionId)
      )

      return { ...prev, collapsedMoveTreeNodes }
    })
  }

  const exportAppState = () => {
    exportState()
  }

  const importAppState = async () => {
    const importedState = await importState()
    setState(currentState => mergeImportedState(currentState, importedState))
  }

  const importPgn = (pgn: string, sourceName: string): PgnImportResult => {
    const result = importPgnIntoState(state, pgn, sourceName)
    setState(result.state)
    return result
  }

  const resetAppState = () => {
    resetState()
    setState(loadState())
  }

  const addTag = (name: string) => {
    const now = new Date().toISOString()
    const tag = {
      id: `tag_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      name,
      createdAt: now,
      updatedAt: now,
      usedForStudies: true,
      showInMoveTree: true
    }
    setState(prev => ({
      ...prev,
      tags: [...prev.tags, tag]
    }))
  }

  const updateTag = (
    id: string,
    updates: Partial<Pick<PositionTag, 'name' | 'usedForStudies' | 'showInMoveTree'>>
  ) => {
    setState(prev => ({
      ...prev,
      tags: prev.tags.map(tag =>
        tag.id === id ? { ...tag, ...updates, updatedAt: new Date().toISOString() } : tag
      )
    }))
  }

  const deleteTag = (id: string) => {
    setState(prev => ({
      ...prev,
      tags: prev.tags.filter(tag => tag.id !== id),
      positionTags: Object.fromEntries(
        Object.entries(prev.positionTags).map(([positionId, tagIds]) => [
          positionId,
          tagIds.filter(tagId => tagId !== id)
        ])
      ),
      moveTags: Object.fromEntries(
        Object.entries(prev.moveTags).map(([positionId, moves]) => [
          positionId,
          Object.fromEntries(
            Object.entries(moves).map(([uci, tagIds]) => [
              uci,
              tagIds.filter(tagId => tagId !== id)
            ])
          )
        ])
      )
    }))
  }

  const deletePosition = (id: string) => {
    setState(prev => {
      const deletedPositionIds = new Set(getPositionIdsToDelete(prev.positions, id))
      if (deletedPositionIds.size === 0) return prev

      const positions = Object.fromEntries(
        Object.entries(prev.positions)
          .filter(([positionId]) => !deletedPositionIds.has(positionId))
          .map(([positionId, position]) => [
            positionId,
            {
              ...position,
              moves: position.moves.filter(move => !deletedPositionIds.has(move.targetPositionId))
            }
          ])
      )
      const moveTags = Object.fromEntries(
        Object.entries(prev.moveTags)
          .filter(([positionId]) => Boolean(positions[positionId]))
          .map(([positionId, moves]) => [
            positionId,
            Object.fromEntries(
              Object.entries(moves).filter(([uci]) =>
                positions[positionId].moves.some(move => move.uci === uci)
              )
            )
          ])
      )
      const currentPositionId = deletedPositionIds.has(prev.currentPositionId)
        ? INITIAL_POSITION_ID
        : prev.currentPositionId
      const positionHistory = prev.positionHistory.filter(
        positionId => Boolean(positions[positionId])
      )
      let positionHistoryIndex = prev.positionHistory
        .slice(0, prev.positionHistoryIndex + 1)
        .filter(positionId => Boolean(positions[positionId]))
        .length - 1
      if (deletedPositionIds.has(prev.currentPositionId)) {
        positionHistory.splice(Math.max(0, positionHistoryIndex + 1))
        if (positionHistory[positionHistory.length - 1] !== INITIAL_POSITION_ID) {
          positionHistory.push(INITIAL_POSITION_ID)
        }
        positionHistoryIndex = positionHistory.length - 1
      } else if (positionHistory[positionHistoryIndex] !== currentPositionId) {
        positionHistory.splice(positionHistoryIndex + 1)
        positionHistory.push(currentPositionId)
        positionHistoryIndex = positionHistory.length - 1
      }
      const historyEntriesToTrim = Math.max(0, positionHistory.length - POSITION_HISTORY_LIMIT)
      if (historyEntriesToTrim > 0) positionHistory.splice(0, historyEntriesToTrim)
      positionHistoryIndex = Math.max(0, positionHistoryIndex - historyEntriesToTrim)

      return {
        ...prev,
        positions,
        positionTags: Object.fromEntries(
          Object.entries(prev.positionTags)
            .filter(([positionId]) => !deletedPositionIds.has(positionId))
        ),
        moveTags,
        reviewSchedule: Object.fromEntries(
          Object.entries(prev.reviewSchedule)
            .filter(([positionId]) => !deletedPositionIds.has(positionId))
        ),
        reviewHistory: Object.fromEntries(
          Object.entries(prev.reviewHistory)
            .filter(([positionId]) => !deletedPositionIds.has(positionId))
        ),
        collapsedMoveTreeNodes: prev.collapsedMoveTreeNodes.filter(
          positionId => !deletedPositionIds.has(positionId)
        ),
        currentPositionId,
        positionHistory,
        positionHistoryIndex
      }
    })
  }

  const togglePositionTag = (positionId: string, tagId: string) => {
    setState(prev => {
      if (!prev.positions[positionId] || !prev.tags.some(tag => tag.id === tagId)) {
        return prev
      }
      const currentTagIds = prev.positionTags[positionId] || []
      const tagIds = currentTagIds.includes(tagId)
        ? currentTagIds.filter(id => id !== tagId)
        : [...currentTagIds, tagId]
      return {
        ...prev,
        positionTags: {
          ...prev.positionTags,
          [positionId]: tagIds
        }
      }
    })
  }

  const toggleMoveTag = (sourcePositionId: string, uci: string, tagId: string) => {
    setState(prev => {
      const sourcePosition = prev.positions[sourcePositionId]
      if (!sourcePosition?.moves.some(move => move.uci === uci) ||
        !prev.tags.some(tag => tag.id === tagId)) {
        return prev
      }

      const currentTagIds = prev.moveTags[sourcePositionId]?.[uci] || []
      const tagIds = currentTagIds.includes(tagId)
        ? currentTagIds.filter(id => id !== tagId)
        : [...currentTagIds, tagId]
      return {
        ...prev,
        moveTags: {
          ...prev.moveTags,
          [sourcePositionId]: {
            ...prev.moveTags[sourcePositionId],
            [uci]: tagIds
          }
        }
      }
    })
  }

  const migrateMoveTagSubtree = (
    sourcePositionId: string,
    uci: string,
    fromTagId: string,
    toTagId: string
  ) => {
    setState(prev => {
      const subtreePositionIds = getMoveSubtreePositionIds(
        prev.positions,
        sourcePositionId,
        uci
      )
      if (
        !subtreePositionIds ||
        fromTagId === toTagId ||
        !prev.tags.some(tag => tag.id === fromTagId) ||
        !prev.tags.some(tag => tag.id === toTagId) ||
        !getMoveSubtreeTagIds(prev, sourcePositionId, uci).includes(fromTagId)
      ) return prev

      const replaceTag = (tagIds: string[]) => {
        const withoutSource = tagIds.filter(tagId => tagId !== fromTagId)
        return withoutSource.includes(toTagId) ? withoutSource : [...withoutSource, toTagId]
      }
      const positionTags = { ...prev.positionTags }
      subtreePositionIds.forEach(positionId => {
        const tagIds = positionTags[positionId] || []
        if (tagIds.includes(fromTagId)) {
          positionTags[positionId] = replaceTag(tagIds)
        }
      })

      const moveTags = { ...prev.moveTags }
      const affectedEdges = [
        { positionId: sourcePositionId, uci },
        ...[...subtreePositionIds].flatMap(positionId =>
          prev.positions[positionId].moves.map(move => ({ positionId, uci: move.uci }))
        )
      ]
      affectedEdges.forEach(({ positionId, uci: moveUci }) => {
        const tagIds = moveTags[positionId]?.[moveUci] || []
        if (!tagIds.includes(fromTagId)) return
        moveTags[positionId] = {
          ...moveTags[positionId],
          [moveUci]: replaceTag(tagIds)
        }
      })

      return { ...prev, positionTags, moveTags }
    })
  }

  const deleteMoveTagSubtree = (
    sourcePositionId: string,
    uci: string,
    tagId: string
  ) => {
    setState(prev => {
      const subtreePositionIds = getMoveSubtreePositionIds(
        prev.positions,
        sourcePositionId,
        uci
      )
      if (
        !subtreePositionIds ||
        !prev.tags.some(tag => tag.id === tagId) ||
        !getMoveSubtreeTagIds(prev, sourcePositionId, uci).includes(tagId)
      ) return prev

      const positionTags = { ...prev.positionTags }
      subtreePositionIds.forEach(positionId => {
        const tagIds = positionTags[positionId] || []
        if (tagIds.includes(tagId)) {
          positionTags[positionId] = tagIds.filter(id => id !== tagId)
        }
      })

      const moveTags = { ...prev.moveTags }
      const affectedEdges = [
        { positionId: sourcePositionId, uci },
        ...[...subtreePositionIds].flatMap(positionId =>
          prev.positions[positionId].moves.map(move => ({ positionId, uci: move.uci }))
        )
      ]
      affectedEdges.forEach(({ positionId, uci: moveUci }) => {
        const tagIds = moveTags[positionId]?.[moveUci] || []
        if (!tagIds.includes(tagId)) return
        moveTags[positionId] = {
          ...moveTags[positionId],
          [moveUci]: tagIds.filter(id => id !== tagId)
        }
      })

      return { ...prev, positionTags, moveTags }
    })
  }

  const reorderMoves = (sourcePositionId: string, orderedMoveUcis: string[]) => {
    setState(prev => {
      const sourcePosition = prev.positions[sourcePositionId]
      if (!sourcePosition) return prev

      const movesByUci = new Map(sourcePosition.moves.map(move => [move.uci, move]))
      if (
        orderedMoveUcis.length !== sourcePosition.moves.length ||
        new Set(orderedMoveUcis).size !== sourcePosition.moves.length ||
        orderedMoveUcis.some(uci => !movesByUci.has(uci))
      ) return prev

      const moves: typeof sourcePosition.moves = []
      for (const uci of orderedMoveUcis) {
        const move = movesByUci.get(uci)
        if (!move) return prev
        moves.push(move)
      }
      if (moves.every((move, index) => move === sourcePosition.moves[index])) return prev

      return {
        ...prev,
        positions: {
          ...prev.positions,
          [sourcePositionId]: { ...sourcePosition, moves }
        }
      }
    })
  }

  const updatePositionComment = (positionId: string, comment: string) => {
    const trimmedComment = comment.trim()
    setState(prev => {
      const position = prev.positions[positionId]
      if (!position) return prev

      const updatedPosition = { ...position }
      if (trimmedComment) updatedPosition.comment = trimmedComment
      else delete updatedPosition.comment

      return {
        ...prev,
        positions: {
          ...prev.positions,
          [positionId]: updatedPosition
        }
      }
    })
  }

  const updatePositionEvaluation = (positionId: string, evaluation: number | null) => {
    if (evaluation !== null && !Number.isFinite(evaluation)) {
      throw new RangeError('Position evaluation must be a finite number')
    }

    setState(prev => {
      const position = prev.positions[positionId]
      if (!position) return prev

      const updatedPosition = { ...position }
      if (evaluation === null) delete updatedPosition.evaluation
      else updatedPosition.evaluation = String(evaluation)

      return {
        ...prev,
        positions: {
          ...prev.positions,
          [positionId]: updatedPosition
        }
      }
    })
  }

  const updateMoveComment = (sourcePositionId: string, uci: string, comment: string) => {
    const trimmedComment = comment.trim()
    setState(prev => {
      const sourcePosition = prev.positions[sourcePositionId]
      if (!sourcePosition?.moves.some(move => move.uci === uci)) return prev

      return {
        ...prev,
        positions: {
          ...prev.positions,
          [sourcePositionId]: {
            ...sourcePosition,
            moves: sourcePosition.moves.map(move => {
              if (move.uci !== uci) return move
              const updatedMove = { ...move }
              if (trimmedComment) updatedMove.comment = trimmedComment
              else delete updatedMove.comment
              return updatedMove
            })
          }
        }
      }
    })
  }

  const recordStudyAttempt = (positionId: string, succeeded: boolean) => {
    setState(prev => {
      if (!prev.positions[positionId]) {
        throw new Error(`Position "${positionId}" does not exist`)
      }
      const reviewedAt = new Date().toISOString()
      const previousHistory = prev.reviewHistory[positionId]
      const attempt: ReviewAttempt = {
        id: crypto.randomUUID(),
        succeeded,
        reviewedAt
      }
      const history = {
        baseline: previousHistory
          ? previousHistory.baseline
          : prev.reviewSchedule[positionId] ?? null,
        attempts: [...(previousHistory?.attempts || []), attempt]
      }
      return {
        ...prev,
        reviewHistory: {
          ...prev.reviewHistory,
          [positionId]: history
        },
        reviewSchedule: {
          ...prev.reviewSchedule,
          [positionId]: gradePositionReview(
            prev.reviewSchedule[positionId],
            succeeded,
            new Date(reviewedAt)
          )
        }
      }
    })
  }

  const addMove = (fromPositionId: string, targetFen: string, san: string, uci: string): string => {
    const targetPositionId = positionIdFromFen(targetFen)
    setState(prev => {
      const sourcePosition = prev.positions[fromPositionId]
      if (!sourcePosition) {
        throw new Error(`Position "${fromPositionId}" does not exist`)
      }
      const existingMove = sourcePosition.moves.find(move => move.uci === uci)
      if (existingMove && existingMove.targetPositionId !== targetPositionId) {
        throw new Error(`Move "${uci}" points to an inconsistent position`)
      }
      const positions = {
        ...prev.positions,
        [targetPositionId]: prev.positions[targetPositionId] || {
          id: targetPositionId,
          fen: targetFen,
          moves: []
        },
        [fromPositionId]: existingMove
          ? sourcePosition
          : {
              ...sourcePosition,
              moves: [
                ...sourcePosition.moves,
                {
                  san,
                  uci,
                  targetPositionId
                }
              ]
            }
      }
      return { ...prev, positions }
    })
    return targetPositionId
  }

  const navigateToPosition = (positionId: string) => {
    setState(prev => {
      const targetPosition = prev.positions[positionId]
      if (!targetPosition) {
        throw new Error(`Position "${positionId}" does not exist`)
      }

      const collapsedMoveTreeNodes = getExpandedCollapsedNodes(prev, positionId)
      if (positionId === prev.currentPositionId) {
        return { ...prev, collapsedMoveTreeNodes }
      }

      const positionHistory = prev.positionHistory.slice(
        0,
        prev.positionHistoryIndex + 1
      )
      positionHistory.push(positionId)
      if (positionHistory.length > POSITION_HISTORY_LIMIT) positionHistory.shift()

      return {
        ...prev,
        currentPositionId: positionId,
        collapsedMoveTreeNodes,
        positionHistory,
        positionHistoryIndex: positionHistory.length - 1
      }
    })
  }

  const undoPositionNavigation = () => {
    setState(prev => {
      if (prev.positionHistoryIndex <= 0) return prev
      const positionHistoryIndex = prev.positionHistoryIndex - 1
      const currentPositionId = prev.positionHistory[positionHistoryIndex]
      if (!prev.positions[currentPositionId]) return prev
      return {
        ...prev,
        currentPositionId,
        positionHistoryIndex,
        collapsedMoveTreeNodes: getExpandedCollapsedNodes(prev, currentPositionId)
      }
    })
  }

  const redoPositionNavigation = () => {
    setState(prev => {
      if (prev.positionHistoryIndex >= prev.positionHistory.length - 1) return prev
      const positionHistoryIndex = prev.positionHistoryIndex + 1
      const currentPositionId = prev.positionHistory[positionHistoryIndex]
      if (!prev.positions[currentPositionId]) return prev
      return {
        ...prev,
        currentPositionId,
        positionHistoryIndex,
        collapsedMoveTreeNodes: getExpandedCollapsedNodes(prev, currentPositionId)
      }
    })
  }

  return (
    <AppStateContext.Provider
      value={{
        state,
        currentTheme,
        updateLightSquareColor,
        updateDarkSquareColor,
        updateBoardSize,
        updateTheme,
        updateSwapBoardExplorer,
        updateBoardOrientation,
        updateMoveExplorerDimensions,
        updateLockWindowResizing,
        updateAutoSelectFirstMove,
        updateStudyAutoAdvanceSeconds,
        toggleMoveTreeNodeCollapsed,
        collapseMoveTreeExceptCurrentPosition,
        addTag,
        updateTag,
        deleteTag,
        deletePosition,
        togglePositionTag,
        toggleMoveTag,
        migrateMoveTagSubtree,
        deleteMoveTagSubtree,
        reorderMoves,
        updatePositionComment,
        updatePositionEvaluation,
        updateMoveComment,
        recordStudyAttempt,
        addMove,
        navigateToPosition,
        undoPositionNavigation,
        redoPositionNavigation,
        exportAppState,
        importAppState,
        importPgn,
        resetAppState
      }}
    >
      {children}
    </AppStateContext.Provider>
  )
}
