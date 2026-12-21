import { decompressFromBase64 } from 'lz-string'
import {
  logPerformanceMetric,
  performanceMetricsEnabled
} from './performanceMetrics'
import { COMPRESSED_STATE_PREFIX, encodeState } from './stateEncoding'
import {
  replayPositionReviewHistory,
  type PositionReviewHistory
} from './reviewSchedule'

/**
 * Application State Management
 * Handles persistence, import, and export of user settings and the position graph
 */

export interface Theme {
  name: string
  background: string
  foreground: string
  accent: string
  cardBackground: string
  headerBackground: string
  headerForeground: string
}

export interface BoardPreferences {
  lightSquareColor: string
  darkSquareColor: string
  boardSize: number
  theme: string // theme name
  boardOrientation?: 'white' | 'black'
  moveExplorerWidth: number
  moveExplorerHeight: number
  swapBoardExplorer?: boolean
  lockWindowResizing?: boolean
  autoSelectFirstMove: boolean
  studyAutoAdvanceSeconds: number
}

/**
 * Represents a directed move edge in the shared position graph
 */
export interface PositionMove {
  san: string // Standard Algebraic Notation (e.g., "e4", "Nf3")
  uci: string // Universal Chess Interface format (e.g., "e2e4")
  targetPositionId: string
  comment?: string // Optional comment about the move
}

/**
 * A chess position shared by every tag and path that reaches it
 */
export interface PositionNode {
  id: string
  fen: string
  moves: PositionMove[]
  comment?: string // Optional comment about the position
  evaluation?: string // Optional evaluation (e.g., "+0.5", "=", "±")
}

export interface PositionTag {
  id: string
  name: string
  createdAt: string
  updatedAt: string
  usedForStudies?: boolean
  showInMoveTree?: boolean
}

export interface PositionReview {
  repetitions: number
  intervalDays: number
  easeFactor: number
  dueAt: string
  attempts: number
  successes: number
  failures: number
  lastReviewedAt: string
}

export interface AppState {
  version: string
  preferences: BoardPreferences
  positions: Record<string, PositionNode>
  tags: PositionTag[]
  positionTags: Record<string, string[]>
  moveTags: Record<string, Record<string, string[]>>
  reviewSchedule: Record<string, PositionReview>
  reviewHistory: Record<string, PositionReviewHistory>
  collapsedMoveTreeNodes: string[]
  currentPositionId: string
  positionHistory: string[]
  positionHistoryIndex: number
  lastModified: string
}

export const INITIAL_POSITION_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
export const POSITION_HISTORY_LIMIT = 50

export function positionIdFromFen(fen: string): string {
  const identity = fen.trim().split(/\s+/).slice(0, 4)
  if (identity.length !== 4) {
    throw new Error('Invalid FEN: expected at least four fields')
  }
  return identity.join('|')
}

export const INITIAL_POSITION_ID = positionIdFromFen(INITIAL_POSITION_FEN)

export function getPositionIdsToDelete(
  positions: AppState['positions'],
  positionId: string
): string[] {
  if (!positions[positionId] || positionId === INITIAL_POSITION_ID) return []

  const descendants = new Set<string>()
  const descendantStack = [positionId]
  while (descendantStack.length > 0) {
    const currentId = descendantStack.pop()!
    if (descendants.has(currentId) || !positions[currentId]) continue
    descendants.add(currentId)
    positions[currentId].moves.forEach(move => descendantStack.push(move.targetPositionId))
  }

  const reachableFromRoot = new Set<string>()
  const reachableStack = [INITIAL_POSITION_ID]
  while (reachableStack.length > 0) {
    const currentId = reachableStack.pop()!
    if (reachableFromRoot.has(currentId) || !positions[currentId]) continue
    reachableFromRoot.add(currentId)
    positions[currentId].moves.forEach(move => {
      if (move.targetPositionId !== positionId) reachableStack.push(move.targetPositionId)
    })
  }

  return [...descendants].filter(id =>
    id !== INITIAL_POSITION_ID && !reachableFromRoot.has(id)
  )
}

export function getMoveSubtreePositionIds(
  positions: AppState['positions'],
  sourcePositionId: string,
  uci: string
): Set<string> | null {
  const selectedMove = positions[sourcePositionId]?.moves.find(move => move.uci === uci)
  if (!selectedMove) return null

  const subtreePositionIds = new Set<string>()
  const subtreeStack = [selectedMove.targetPositionId]
  while (subtreeStack.length > 0) {
    const positionId = subtreeStack.pop()!
    if (subtreePositionIds.has(positionId)) continue
    const position = positions[positionId]
    if (!position) continue
    subtreePositionIds.add(positionId)
    position.moves.forEach(move => subtreeStack.push(move.targetPositionId))
  }

  return subtreePositionIds
}

export function getMoveSubtreeTagIds(
  state: Pick<AppState, 'positions' | 'positionTags' | 'moveTags'>,
  sourcePositionId: string,
  uci: string
): string[] {
  if (!state.positions[sourcePositionId]?.moves.some(move => move.uci === uci)) return []
  const subtreePositionIds = getMoveSubtreePositionIds(
    state.positions,
    sourcePositionId,
    uci
  )
  if (!subtreePositionIds) return []

  const tagIds = new Set(state.moveTags[sourcePositionId]?.[uci] || [])
  subtreePositionIds.forEach(positionId => {
    state.positionTags[positionId]?.forEach(tagId => tagIds.add(tagId))
    state.positions[positionId].moves.forEach(move => {
      state.moveTags[positionId]?.[move.uci]?.forEach(tagId => tagIds.add(tagId))
    })
  })
  return [...tagIds]
}

export function createInitialPosition(): PositionNode {
  return {
    id: INITIAL_POSITION_ID,
    fen: INITIAL_POSITION_FEN,
    moves: [],
    comment: 'Starting position'
  }
}

// Built-in themes
export const THEMES: Record<string, Theme> = {
  calico: {
    name: 'Calico',
    background: 'linear-gradient(135deg, #ffffff 0%, #fff8f1 55%, #f1f1f1 100%)',
    foreground: '#1a1a1a',
    accent: '#b84a00',
    cardBackground: 'rgba(255, 255, 255, 0.96)',
    headerBackground: '#f2f2f2',
    headerForeground: '#1a1a1a'
  },
  orangeTabby: {
    name: 'Orange Tabby',
    background: 'linear-gradient(135deg, #f4e4d7 0%, #e8d5c4 25%, #d4a574 50%, #8b6f47 75%, #5a4a3a 100%)',
    foreground: '#2c1810',
    accent: '#d4a574',
    cardBackground: 'rgba(244, 228, 215, 0.95)',
    headerBackground: '#d4a574',
    headerForeground: '#2c1810'
  },
  blue: {
    name: 'Russian Blue',
    background: 'linear-gradient(135deg, #1e3c72 0%, #2a5298 100%)',
    foreground: '#1a1a1a',
    accent: '#4a90e2',
    cardBackground: 'rgba(255, 255, 255, 0.95)',
    headerBackground: '#2a5298',
    headerForeground: '#ffffff'
  },
  dark: {
    name: 'Bombay',
    background: 'linear-gradient(135deg, #232526 0%, #414345 100%)',
    foreground: '#ffffff',
    accent: '#667eea',
    cardBackground: 'rgba(60, 60, 60, 0.95)',
    headerBackground: '#232526',
    headerForeground: '#ffffff'
  },
  forest: {
    name: 'Norwegian Forest',
    background: 'linear-gradient(135deg, #134e5e 0%, #71b280 100%)',
    foreground: '#1a1a1a',
    accent: '#71b280',
    cardBackground: 'rgba(255, 255, 255, 0.95)',
    headerBackground: '#134e5e',
    headerForeground: '#ffffff'
  },
  gray: {
    name: 'Silver Tabby',
    background: 'linear-gradient(135deg, #f1f3f5 0%, #dfe3e7 50%, #aeb6bf 100%)',
    foreground: '#202428',
    accent: '#58636e',
    cardBackground: 'rgba(255, 255, 255, 0.95)',
    headerBackground: '#dfe3e7',
    headerForeground: '#202428'
  }
}

export const DEFAULT_STATE: AppState = {
  version: '1.0.0',
  preferences: {
    lightSquareColor: '#f0d9b5',
    darkSquareColor: '#b58863',
    boardSize: 480,
    theme: 'calico',
    boardOrientation: 'white',
    moveExplorerWidth: 320,
    moveExplorerHeight: 400,
    swapBoardExplorer: false,
    lockWindowResizing: false,
    autoSelectFirstMove: false,
    studyAutoAdvanceSeconds: 0
  },
  positions: {
    [INITIAL_POSITION_ID]: createInitialPosition()
  },
  tags: [],
  positionTags: {},
  moveTags: {},
  reviewSchedule: {},
  reviewHistory: {},
  collapsedMoveTreeNodes: [],
  currentPositionId: INITIAL_POSITION_ID,
  positionHistory: [INITIAL_POSITION_ID],
  positionHistoryIndex: 0,
  lastModified: new Date().toISOString()
}

const STORAGE_KEY = 'calicoChessGraphState'
export const LARGE_GRAPH_POSITION_THRESHOLD = 1000

function normalizePositionHistory(
  history: unknown,
  historyIndex: unknown,
  currentPositionId: string,
  positions: AppState['positions']
): Pick<AppState, 'positionHistory' | 'positionHistoryIndex'> {
  const validHistory = Array.isArray(history)
    ? history.filter((positionId): positionId is string =>
        typeof positionId === 'string' && Boolean(positions[positionId])
      )
    : []
  let index = typeof historyIndex === 'number' && Number.isInteger(historyIndex)
    ? Math.max(0, Math.min(historyIndex, validHistory.length - 1))
    : validHistory.length - 1

  if (validHistory[index] !== currentPositionId) {
    const currentIndex = validHistory.lastIndexOf(currentPositionId)
    if (currentIndex >= 0) {
      index = currentIndex
    } else {
      validHistory.splice(index + 1)
      validHistory.push(currentPositionId)
      index = validHistory.length - 1
    }
  }

  if (validHistory.length === 0) {
    validHistory.push(currentPositionId)
    index = 0
  }

  const firstRetainedIndex = Math.max(0, validHistory.length - POSITION_HISTORY_LIMIT)
  return {
    positionHistory: validHistory.slice(firstRetainedIndex),
    positionHistoryIndex: Math.max(0, index - firstRetainedIndex)
  }
}

interface BackgroundSaveRequest {
  id: number
  state: AppState
  startedAt: number
  serializedAt: number
  serializedCharacters: number
  serialized: string
  positions: number
}

interface BackgroundEncodeResult {
  requestId: number
  stored: string
  compressed: boolean
  encodingMs: number
}

let stateSaveWorker: Worker | null = null
let activeBackgroundSave: BackgroundSaveRequest | null = null
let pendingBackgroundSave: BackgroundSaveRequest | null = null
let nextBackgroundSaveId = 0
let pageHideHandlerRegistered = false

function beginBackgroundSave(request: BackgroundSaveRequest): void {
  const worker = stateSaveWorker
  if (!worker) {
    saveState(request.state)
    return
  }

  activeBackgroundSave = request
  try {
    worker.postMessage({ requestId: request.id, serialized: request.serialized })
  } catch (error) {
    activeBackgroundSave = null
    worker.terminate()
    stateSaveWorker = null
    throw error
  }
}

function handleBackgroundSaveResult(result: BackgroundEncodeResult): void {
  const request = activeBackgroundSave
  if (!request || request.id !== result.requestId) return
  activeBackgroundSave = null

  if (pendingBackgroundSave) {
    const pending = pendingBackgroundSave
    pendingBackgroundSave = null
    try {
      beginBackgroundSave(pending)
    } catch (error) {
      console.error('Failed to continue background state save; falling back to synchronous save:', error)
      try {
        saveState(pending.state)
      } catch (saveError) {
        console.error('Failed to save state after background encoding failed:', saveError)
      }
    }
    return
  }

  try {
    const storageStartedAt = performance.now()
    localStorage.setItem(STORAGE_KEY, result.stored)
    const savedAt = performance.now()
    logPerformanceMetric('state-save', {
      positions: request.positions,
      serializedCharacters: request.serializedCharacters,
      storedCharacters: result.stored.length,
      compressed: result.compressed,
      serializationMs: Number((request.serializedAt - request.startedAt).toFixed(1)),
      encodingMs: result.encodingMs,
      storageWriteMs: Number((savedAt - storageStartedAt).toFixed(1)),
      totalMs: Number((savedAt - request.startedAt).toFixed(1)),
      backgroundEncoding: true
    })
  } catch (error) {
    console.error('Failed to save state to localStorage:', error)
  }
}

function handleBackgroundSaveError(event: ErrorEvent): void {
  console.error('Background state encoding failed; falling back to synchronous save:', event.message)
  stateSaveWorker?.terminate()
  stateSaveWorker = null
  const request = pendingBackgroundSave || activeBackgroundSave
  pendingBackgroundSave = null
  activeBackgroundSave = null
  if (!request) return

  try {
    saveState(request.state)
  } catch (error) {
    console.error('Failed to save state after background encoding failed:', error)
  }
}

function flushBackgroundSaveOnPageHide(): void {
  const request = pendingBackgroundSave || activeBackgroundSave
  if (!request) return

  stateSaveWorker?.terminate()
  stateSaveWorker = null
  activeBackgroundSave = null
  pendingBackgroundSave = null
  try {
    saveState(request.state)
  } catch (error) {
    console.error('Failed to flush state before leaving the page:', error)
  }
}

function pickAppStateFields(state: AppState): AppState {
  const picked = { ...state }
  Object.keys(picked).forEach(key => {
    if (!(key in DEFAULT_STATE)) Reflect.deleteProperty(picked, key)
  })
  picked.positions = Object.fromEntries(
    Object.entries(picked.positions).map(([positionId, position]) => [
      positionId,
      {
        ...position,
        moves: position.moves.map(move => {
          const normalizedMove = { ...move }
          Reflect.deleteProperty(normalizedMove, 'isMainLine')
          return normalizedMove
        })
      }
    ])
  )
  return picked
}

function mergeComments(existing?: string, incoming?: string): string | undefined {
  if (!existing) return incoming
  if (!incoming) return existing

  const existingLines = new Set(existing.split('\n'))
  const newLines = incoming.split('\n').filter(line => !existingLines.has(line))
  return newLines.length > 0 ? `${existing}\n${newLines.join('\n')}` : existing
}

/**
 * Merge an imported backup into the current state without replacing existing data.
 */
export function mergeImportedState(existing: AppState, imported: AppState): AppState {
  const tags = [...existing.tags]
  const tagIdMap = new Map<string, string>()

  for (const importedTag of imported.tags) {
    const matchingTag = tags.find(tag =>
      tag.id === importedTag.id || tag.name === importedTag.name
    )
    if (matchingTag) {
      tagIdMap.set(importedTag.id, matchingTag.id)
    } else {
      tags.push(importedTag)
      tagIdMap.set(importedTag.id, importedTag.id)
    }
  }

  const positions = { ...existing.positions }
  for (const [positionId, importedPosition] of Object.entries(imported.positions)) {
    const existingPosition = positions[positionId]
    if (!existingPosition) {
      positions[positionId] = importedPosition
      continue
    }

    const moves = [...existingPosition.moves]
    for (const importedMove of importedPosition.moves) {
      const existingMoveIndex = moves.findIndex(move => move.uci === importedMove.uci)
      if (existingMoveIndex === -1) {
        moves.push(importedMove)
      } else {
        const existingMove = moves[existingMoveIndex]
        moves[existingMoveIndex] = {
          ...importedMove,
          ...existingMove,
          comment: mergeComments(existingMove.comment, importedMove.comment)
        }
      }
    }

    positions[positionId] = {
      ...importedPosition,
      ...existingPosition,
      moves,
      comment: mergeComments(existingPosition.comment, importedPosition.comment),
      evaluation: existingPosition.evaluation ?? importedPosition.evaluation
    }
  }

  const mergeTagIds = (existingIds: string[] = [], importedIds: string[] = []) => {
    const mergedIds = [...existingIds]
    for (const importedId of importedIds) {
      const mappedId = tagIdMap.get(importedId)
      if (mappedId && !mergedIds.includes(mappedId)) mergedIds.push(mappedId)
    }
    return mergedIds
  }

  const positionTags = { ...existing.positionTags }
  for (const [positionId, importedTagIds] of Object.entries(imported.positionTags)) {
    positionTags[positionId] = mergeTagIds(positionTags[positionId], importedTagIds)
  }

  const moveTags = { ...existing.moveTags }
  for (const [positionId, importedMoves] of Object.entries(imported.moveTags)) {
    const positionMoveTags = { ...moveTags[positionId] }
    for (const [uci, importedTagIds] of Object.entries(importedMoves)) {
      positionMoveTags[uci] = mergeTagIds(positionMoveTags[uci], importedTagIds)
    }
    moveTags[positionId] = positionMoveTags
  }

  const existingHistoryIsDefault =
    existing.currentPositionId === INITIAL_POSITION_ID &&
    existing.positionHistory.length === 1 &&
    existing.positionHistory[0] === INITIAL_POSITION_ID &&
    existing.positionHistoryIndex === 0
  const currentPositionId = positions[existing.currentPositionId]
    ? existing.currentPositionId
    : positions[imported.currentPositionId]
      ? imported.currentPositionId
      : INITIAL_POSITION_ID
  const positionHistory = normalizePositionHistory(
    existingHistoryIsDefault ? imported.positionHistory : existing.positionHistory,
    existingHistoryIsDefault ? imported.positionHistoryIndex : existing.positionHistoryIndex,
    currentPositionId,
    positions
  )
  const reviewHistory: AppState['reviewHistory'] = {
    ...(imported.reviewHistory || {}),
    ...(existing.reviewHistory || {})
  }
  const reviewSchedule = {
    ...imported.reviewSchedule,
    ...existing.reviewSchedule
  }

  for (const [positionId, importedHistory] of Object.entries(imported.reviewHistory || {})) {
    const existingHistory = existing.reviewHistory?.[positionId]
    if (!existingHistory) continue

    const attempts = new Map(
      [...importedHistory.attempts, ...existingHistory.attempts]
        .map(attempt => [attempt.id, attempt])
    )
    reviewHistory[positionId] = {
      baseline: existingHistory.baseline ?? importedHistory.baseline,
      attempts: [...attempts.values()]
    }
  }

  for (const [positionId, history] of Object.entries(reviewHistory)) {
    const review = replayPositionReviewHistory(history)
    if (review) reviewSchedule[positionId] = review
  }

  return {
    ...imported,
    ...existing,
    preferences: {
      ...imported.preferences,
      ...existing.preferences
    },
    positions,
    tags,
    positionTags,
    moveTags,
    reviewSchedule,
    reviewHistory,
    collapsedMoveTreeNodes: [
      ...new Set([...existing.collapsedMoveTreeNodes, ...imported.collapsedMoveTreeNodes])
    ],
    currentPositionId,
    ...positionHistory
  }
}

/**
 * Load state from localStorage
 */
export function loadState(): AppState {
  try {
    const collectMetrics = performanceMetricsEnabled()
    const startedAt = collectMetrics ? performance.now() : 0
    const stored = localStorage.getItem(STORAGE_KEY)
    const readAt = collectMetrics ? performance.now() : 0
    if (stored) {
      const serialized = stored.startsWith(COMPRESSED_STATE_PREFIX)
        ? decompressFromBase64(stored.slice(COMPRESSED_STATE_PREFIX.length))
        : stored
      const decodedAt = collectMetrics ? performance.now() : 0
      if (serialized === null) throw new Error('Failed to decompress stored state')
      const parsed = pickAppStateFields(JSON.parse(serialized) as AppState)
      const parsedAt = collectMetrics ? performance.now() : 0
      const positions = {
        ...DEFAULT_STATE.positions,
        ...parsed.positions
      }
      // Validate and merge with defaults to handle version changes
      const loadedState: AppState = {
        ...DEFAULT_STATE,
        ...parsed,
        preferences: {
          ...DEFAULT_STATE.preferences,
          ...parsed.preferences
        },
        positions,
        tags: parsed.tags || [],
        positionTags: parsed.positionTags || {},
        moveTags: parsed.moveTags || {},
        reviewSchedule: parsed.reviewSchedule || {},
        reviewHistory: parsed.reviewHistory || {},
        currentPositionId: positions[parsed.currentPositionId] ? parsed.currentPositionId : INITIAL_POSITION_ID,
        ...normalizePositionHistory(
          parsed.positionHistory,
          parsed.positionHistoryIndex,
          positions[parsed.currentPositionId] ? parsed.currentPositionId : INITIAL_POSITION_ID,
          positions
        )
      }
      if (
        Object.keys(positions).length > LARGE_GRAPH_POSITION_THRESHOLD &&
        loadedState.collapsedMoveTreeNodes.length === 0
      ) {
        loadedState.collapsedMoveTreeNodes = Object.entries(positions)
          .filter(([positionId, position]) =>
            position.moves.length > 1 &&
            position.moves.some(move => loadedState.moveTags[positionId]?.[move.uci]?.length)
          )
          .map(([positionId]) => positionId)
      }
      if (collectMetrics) {
        const completedAt = performance.now()
        logPerformanceMetric('state-load', {
          positions: Object.keys(positions).length,
          storedCharacters: stored.length,
          compressed: stored.startsWith(COMPRESSED_STATE_PREFIX),
          storageReadMs: Number((readAt - startedAt).toFixed(1)),
          decodeMs: Number((decodedAt - readAt).toFixed(1)),
          parseMs: Number((parsedAt - decodedAt).toFixed(1)),
          mergeMs: Number((completedAt - parsedAt).toFixed(1)),
          totalMs: Number((completedAt - startedAt).toFixed(1))
        })
      }
      return loadedState
    }
  } catch (error) {
    console.error('Failed to load state from localStorage:', error)
  }
  return DEFAULT_STATE
}

/**
 * Save state to localStorage
 */
export function saveState(state: AppState): void {
  try {
    const collectMetrics = performanceMetricsEnabled()
    const startedAt = collectMetrics ? performance.now() : 0
    const stateToSave = {
      ...state,
      lastModified: new Date().toISOString()
    }
    const serialized = JSON.stringify(stateToSave)
    const serializedAt = collectMetrics ? performance.now() : 0
    const { stored, compressed: isCompressed } = encodeState(serialized)
    const encodedAt = collectMetrics ? performance.now() : 0
    localStorage.setItem(STORAGE_KEY, stored)
    if (collectMetrics) {
      const savedAt = performance.now()
      logPerformanceMetric('state-save', {
        positions: Object.keys(state.positions).length,
        serializedCharacters: serialized.length,
        storedCharacters: stored.length,
        compressed: isCompressed,
        serializationMs: Number((serializedAt - startedAt).toFixed(1)),
        encodingMs: Number((encodedAt - serializedAt).toFixed(1)),
        storageWriteMs: Number((savedAt - encodedAt).toFixed(1)),
        totalMs: Number((savedAt - startedAt).toFixed(1))
      })
    }
  } catch (error) {
    console.error('Failed to save state to localStorage:', error)
    throw new Error('Failed to save state')
  }
}

/**
 * Persist large graphs without blocking the UI while compressing them.
 */
export function saveStateInBackground(state: AppState): void {
  if (
    typeof Worker === 'undefined' ||
    Object.keys(state.positions).length <= LARGE_GRAPH_POSITION_THRESHOLD
  ) {
    saveState(state)
    return
  }

  try {
    if (!stateSaveWorker) {
      stateSaveWorker = new Worker(new URL('./stateEncoding.worker.ts', import.meta.url), {
        type: 'module'
      })
      stateSaveWorker.onmessage = event => {
        handleBackgroundSaveResult(event.data as BackgroundEncodeResult)
      }
      stateSaveWorker.onerror = handleBackgroundSaveError
    }
    if (!pageHideHandlerRegistered && typeof window !== 'undefined') {
      window.addEventListener('pagehide', flushBackgroundSaveOnPageHide)
      pageHideHandlerRegistered = true
    }

    const startedAt = performance.now()
    const serialized = JSON.stringify({
      ...state,
      lastModified: new Date().toISOString()
    })
    const serializedAt = performance.now()
    const request: BackgroundSaveRequest = {
      id: nextBackgroundSaveId++,
      state,
      startedAt,
      serializedAt,
      serializedCharacters: serialized.length,
      serialized,
      positions: Object.keys(state.positions).length
    }

    if (activeBackgroundSave) {
      pendingBackgroundSave = request
    } else {
      beginBackgroundSave(request)
    }
  } catch (error) {
    console.error('Failed to start background state save; falling back to synchronous save:', error)
    saveState(state)
  }
}

/**
 * Get current theme
 */
export function getCurrentTheme(state: AppState): Theme {
  return THEMES[state.preferences.theme] || THEMES.calico
}

/**
 * Export state as JSON file
 */
export function exportState(): void {
  try {
    const state = loadState()
    const dataStr = JSON.stringify(state, null, 2)
    const dataBlob = new Blob([dataStr], { type: 'application/json' })
    
    const url = URL.createObjectURL(dataBlob)
    const link = document.createElement('a')
    link.href = url
    const timestamp = new Date().toISOString().replace(/:/g, '-').split('.')[0] // YYYY-MM-DDTHH-MM-SS
    link.download = `calico-chess-state-${timestamp}.json`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  } catch (error) {
    console.error('Failed to export state:', error)
    throw new Error('Failed to export state')
  }
}

/**
 * Import state from JSON file
 * Returns a promise that resolves when the user selects a file
 */
export function importState(): Promise<AppState> {
  return new Promise((resolve, reject) => {
    try {
      const input = document.createElement('input')
      input.type = 'file'
      input.accept = 'application/json,.json'
      
      input.onchange = async (e) => {
        const file = (e.target as HTMLInputElement).files?.[0]
        if (!file) {
          reject(new Error('No file selected'))
          return
        }
        
        try {
          const text = await file.text()
          const importedState = pickAppStateFields(JSON.parse(text) as AppState)
          
          // Validate the imported graph state has required fields
          if (
            !importedState.preferences ||
            !importedState.version ||
            !importedState.positions ||
            !importedState.tags ||
            !importedState.positionTags
          ) {
            throw new Error('Invalid state file format')
          }
          
          // Merge with defaults to ensure all fields exist
          const validatedState: AppState = {
            ...DEFAULT_STATE,
            ...importedState,
            preferences: {
              ...DEFAULT_STATE.preferences,
              ...importedState.preferences
            },
            positions: {
              ...DEFAULT_STATE.positions,
              ...importedState.positions
            },
            tags: importedState.tags,
            positionTags: importedState.positionTags,
            moveTags: importedState.moveTags || {},
            reviewSchedule: importedState.reviewSchedule || {},
            reviewHistory: importedState.reviewHistory || {},
            currentPositionId: (
              importedState.currentPositionId &&
              importedState.positions[importedState.currentPositionId]
            )
              ? importedState.currentPositionId
              : INITIAL_POSITION_ID,
            ...normalizePositionHistory(
              importedState.positionHistory,
              importedState.positionHistoryIndex,
              importedState.currentPositionId &&
              importedState.positions[importedState.currentPositionId]
                ? importedState.currentPositionId
                : INITIAL_POSITION_ID,
              {
                ...DEFAULT_STATE.positions,
                ...importedState.positions
              }
            )
          }
          
          resolve(validatedState)
        } catch (error) {
          console.error('Failed to parse imported file:', error)
          reject(new Error('Invalid JSON file or corrupted state'))
        }
      }
      
      input.oncancel = () => {
        reject(new Error('Import cancelled'))
      }
      
      document.body.appendChild(input)
      input.click()
      document.body.removeChild(input)
    } catch (error) {
      console.error('Failed to import state:', error)
      reject(error)
    }
  })
}

/**
 * Reset state to defaults
 */
export function resetState(): void {
  saveState(DEFAULT_STATE)
}
