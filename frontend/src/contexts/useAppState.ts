import { createContext, useContext } from 'react'
import type { AppState, PositionTag, Theme } from '../utils/appState'
import type { PgnImportResult } from '../utils/pgnImport'

export interface AppStateContextType {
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
  updateAutoSelectFirstMove: (enabled: boolean) => void
  updateStudyAutoAdvanceSeconds: (seconds: number) => void
  toggleMoveTreeNodeCollapsed: (positionId: string) => void
  collapseMoveTreeExceptCurrentPosition: () => void
  addTag: (name: string) => void
  updateTag: (id: string, updates: Partial<Pick<PositionTag, 'name' | 'usedForStudies' | 'showInMoveTree'>>) => void
  deleteTag: (id: string) => void
  deletePosition: (id: string) => void
  togglePositionTag: (positionId: string, tagId: string) => void
  toggleMoveTag: (sourcePositionId: string, uci: string, tagId: string) => void
  migrateMoveTagSubtree: (
    sourcePositionId: string,
    uci: string,
    fromTagId: string,
    toTagId: string
  ) => void
  deleteMoveTagSubtree: (sourcePositionId: string, uci: string, tagId: string) => void
  reorderMoves: (sourcePositionId: string, orderedMoveUcis: string[]) => void
  updatePositionComment: (positionId: string, comment: string) => void
  updatePositionEvaluation: (positionId: string, evaluation: number | null) => void
  updateMoveComment: (sourcePositionId: string, uci: string, comment: string) => void
  recordStudyAttempt: (positionId: string, succeeded: boolean) => void
  addMove: (fromPositionId: string, targetFen: string, san: string, uci: string) => string
  navigateToPosition: (positionId: string) => void
  undoPositionNavigation: () => void
  redoPositionNavigation: () => void
  exportAppState: () => void
  importAppState: () => Promise<void>
  importPgn: (pgn: string, sourceName: string) => PgnImportResult
  resetAppState: () => void
}

export const AppStateContext = createContext<AppStateContextType | undefined>(undefined)

export function useAppState() {
  const context = useContext(AppStateContext)
  if (context === undefined) {
    throw new Error('useAppState must be used within an AppStateProvider')
  }
  return context
}
