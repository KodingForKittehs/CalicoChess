import { createContext, useContext, useState, useEffect } from 'react'
import type { ReactNode } from 'react'
import type { AppState, PositionTag, Theme } from '../utils/appState'
import { importPgnIntoState } from '../utils/pgnImport'
import type { PgnImportResult } from '../utils/pgnImport'
import { gradePositionReview } from '../utils/study'
import { 
  loadState, 
  saveStateInBackground,
  exportState, 
  importState, 
  resetState, 
  getCurrentTheme, 
  THEMES,
  INITIAL_POSITION_ID,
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

interface AppStateContextType {
  state: AppState
  currentTheme: Theme
  updateLightSquareColor: (color: string) => void
  updateDarkSquareColor: (color: string) => void
  updateBoardSize: (size: number) => void
  updateTheme: (themeName: string) => void
  updateSwapBoardExplorer: (swap: boolean) => void
  updateBoardOrientation: (orientation: 'white' | 'black') => void
  updateMoveExplorerDimensions: (width: number, height: number) => void
  updateLockWindowResizing: (locked: boolean) => void
  toggleMoveTreeNodeCollapsed: (positionId: string) => void
  collapseMoveTreeExceptCurrentPosition: () => void
  addTag: (name: string) => void
  updateTag: (id: string, updates: Partial<Pick<PositionTag, 'name' | 'usedForStudies' | 'showInMoveTree'>>) => void
  deleteTag: (id: string) => void
  deletePosition: (id: string) => void
  togglePositionTag: (positionId: string, tagId: string) => void
  toggleMoveTag: (sourcePositionId: string, uci: string, tagId: string) => void
  reorderMoves: (sourcePositionId: string, orderedMoveUcis: string[]) => void
  updatePositionComment: (positionId: string, comment: string) => void
  recordStudyAttempt: (positionId: string, succeeded: boolean) => void
  addMove: (fromPositionId: string, targetFen: string, san: string, uci: string) => string
  navigateToPosition: (positionId: string) => void
  exportAppState: () => void
  importAppState: () => Promise<void>
  importPgn: (pgn: string, sourceName: string) => PgnImportResult
  resetAppState: () => void
}

const AppStateContext = createContext<AppStateContextType | undefined>(undefined)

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
    const newState = await importState()
    setState(newState)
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
        collapsedMoveTreeNodes: prev.collapsedMoveTreeNodes.filter(
          positionId => !deletedPositionIds.has(positionId)
        ),
        currentPositionId: deletedPositionIds.has(prev.currentPositionId)
          ? INITIAL_POSITION_ID
          : prev.currentPositionId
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

  const recordStudyAttempt = (positionId: string, succeeded: boolean) => {
    setState(prev => {
      if (!prev.positions[positionId]) {
        throw new Error(`Position "${positionId}" does not exist`)
      }
      return {
        ...prev,
        reviewSchedule: {
          ...prev.reviewSchedule,
          [positionId]: gradePositionReview(prev.reviewSchedule[positionId], succeeded)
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
                  targetPositionId,
                  isMainLine: sourcePosition.moves.length === 0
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

      const path = getPathToPosition(prev.positions, positionId)
      const branchPositionIds = new Set(
        (path || []).slice(0, -1).filter(pathPositionId =>
          prev.positions[pathPositionId].moves.filter(
            move => prev.positions[move.targetPositionId]
          ).length > 1
        )
      )
      const collapsedMoveTreeNodes = prev.collapsedMoveTreeNodes.filter(
        collapsedId => !branchPositionIds.has(collapsedId)
      )

      return {
        ...prev,
        currentPositionId: positionId,
        collapsedMoveTreeNodes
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
        toggleMoveTreeNodeCollapsed,
        collapseMoveTreeExceptCurrentPosition,
        addTag,
        updateTag,
        deleteTag,
        deletePosition,
        togglePositionTag,
        toggleMoveTag,
        reorderMoves,
        updatePositionComment,
        recordStudyAttempt,
        addMove,
        navigateToPosition,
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

// Custom hook for easy access
export function useAppState() {
  const context = useContext(AppStateContext)
  if (context === undefined) {
    throw new Error('useAppState must be used within an AppStateProvider')
  }
  return context
}
