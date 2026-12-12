import { Chess } from 'chess.js'
import type { AppState, PositionNode, PositionTag } from './appState'
import { logPerformanceMetric } from './performanceMetrics'
import {
  INITIAL_POSITION_FEN,
  INITIAL_POSITION_ID,
  LARGE_GRAPH_POSITION_THRESHOLD,
  positionIdFromFen
} from './appState'

type PgnToken =
  | { type: 'header'; key: string; value: string }
  | { type: 'comment'; value: string }
  | { type: 'variation-start' | 'variation-end' }
  | { type: 'word'; value: string }

interface PgnGame {
  headers: Record<string, string>
  tokens: PgnToken[]
}

export interface PgnImportResult {
  state: AppState
  positionsAdded: number
  movesAdded: number
  tagName: string
}

function tokenizePgn(pgn: string): PgnToken[] {
  const tokens: PgnToken[] = []
  let index = 0

  while (index < pgn.length) {
    const character = pgn[index]
    if (/\s/.test(character)) {
      index++
      continue
    }

    if (character === '{') {
      const commentEnd = pgn.indexOf('}', index + 1)
      if (commentEnd === -1) throw new Error('Unclosed PGN comment')
      tokens.push({ type: 'comment', value: pgn.slice(index + 1, commentEnd) })
      index = commentEnd + 1
      continue
    }

    if (character === ';') {
      const commentEnd = pgn.indexOf('\n', index + 1)
      tokens.push({
        type: 'comment',
        value: pgn.slice(index + 1, commentEnd === -1 ? pgn.length : commentEnd)
      })
      index = commentEnd === -1 ? pgn.length : commentEnd + 1
      continue
    }

    if (character === '(' || character === ')') {
      tokens.push({ type: character === '(' ? 'variation-start' : 'variation-end' })
      index++
      continue
    }

    if (character === '[') {
      const headerEnd = pgn.indexOf(']', index + 1)
      if (headerEnd === -1) throw new Error('Unclosed PGN header')
      const header = pgn.slice(index, headerEnd + 1)
      const match = header.match(/^\[([A-Za-z][A-Za-z0-9_]*)\s+"((?:\\.|[^"\\])*)"\]$/)
      if (!match) throw new Error('Invalid PGN header')
      tokens.push({
        type: 'header',
        key: match[1],
        value: match[2].replace(/\\(["\\])/g, '$1')
      })
      index = headerEnd + 1
      continue
    }

    const wordStart = index
    while (
      index < pgn.length &&
      !/\s/.test(pgn[index]) &&
      !'(){};['.includes(pgn[index])
    ) {
      index++
    }
    if (index === wordStart) throw new Error('Invalid PGN token')
    tokens.push({ type: 'word', value: pgn.slice(wordStart, index) })
  }

  return tokens
}

function splitGames(tokens: PgnToken[]): PgnGame[] {
  const games: PgnGame[] = []
  let game: PgnGame = { headers: {}, tokens: [] }

  for (const token of tokens) {
    if (token.type === 'header') {
      if (game.tokens.length > 0) {
        games.push(game)
        game = { headers: {}, tokens: [] }
      }
      game.headers[token.key] = token.value
    } else {
      game.tokens.push(token)
    }
  }

  if (game.tokens.length > 0 || Object.keys(game.headers).length > 0) {
    games.push(game)
  }
  return games
}

function normalizeMoveToken(value: string): string | null {
  let move = value.replace(/^\d+\.(?:\.\.)?/, '').replace(/^\.\.\./, '')
  move = move.replace(/[!?]+$/, '')

  if (
    !move ||
    /^\d+\.{1,3}$/.test(move) ||
    /^\$[0-9]+$/.test(move) ||
    /^(1-0|0-1|1\/2-1\/2|\*)$/.test(move) ||
    /^e\.p\.?$/i.test(move)
  ) {
    return null
  }

  return move
}

function getTagName(sourceName: string, existingTags: PositionTag[]): string {
  const baseName = sourceName
    .split(/[\\/]/)
    .pop()
    ?.replace(/\.[^.]+$/, '')
    .trim() || 'Imported PGN'
  let tagName = baseName
  let suffix = 2
  while (existingTags.some(tag => tag.name === tagName)) {
    tagName = `${baseName} (${suffix})`
    suffix++
  }
  return tagName
}

function createTag(name: string, existingTags: PositionTag[]): PositionTag {
  const now = new Date().toISOString()
  const existingIds = new Set(existingTags.map(tag => tag.id))
  const baseId = `tag_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`
  let id = baseId
  let suffix = 2
  while (existingIds.has(id)) {
    id = `${baseId}_${suffix}`
    suffix++
  }
  return {
    id,
    name,
    createdAt: now,
    updatedAt: now,
    usedForStudies: true,
    showInMoveTree: true
  }
}

export function importPgnIntoState(
  state: AppState,
  pgn: string,
  sourceName: string
): PgnImportResult {
  const startedAt = performance.now()
  const games = splitGames(tokenizePgn(pgn))
  const positions: Record<string, PositionNode> = { ...state.positions }
  const moveTags = { ...state.moveTags }
  const tagName = getTagName(sourceName, state.tags)
  const tag = createTag(tagName, state.tags)
  const addedPositionIds = new Set<string>()
  const importedSourcePositionIds = new Set<string>()
  let movesAdded = 0
  let movesParsed = 0

  const ensurePosition = (fen: string): string => {
    const id = positionIdFromFen(fen)
    if (!positions[id]) {
      positions[id] = { id, fen, moves: [] }
      addedPositionIds.add(id)
    }
    return id
  }

  const addPositionComment = (fen: string, value: string) => {
    const comment = value.trim()
    if (!comment) return

    const positionId = ensurePosition(fen)
    const position = positions[positionId]
    const existingComment = position.comment
    if (
      existingComment === comment ||
      existingComment?.startsWith(`${comment}\n`) ||
      existingComment?.endsWith(`\n${comment}`) ||
      existingComment?.includes(`\n${comment}\n`)
    ) {
      return
    }

    positions[positionId] = {
      ...position,
      comment: existingComment ? `${existingComment}\n${comment}` : comment
    }
  }

  const addMoveTag = (sourceId: string, uci: string) => {
    const taggedMoves = moveTags[sourceId] || {}
    const tagIds = taggedMoves[uci] || []
    if (!tagIds.includes(tag.id)) {
      moveTags[sourceId] = {
        ...taggedMoves,
        [uci]: [...tagIds, tag.id]
      }
    }
  }

  const importGame = (game: PgnGame) => {
    let chess: Chess
    try {
      chess = new Chess(game.headers.FEN || INITIAL_POSITION_FEN)
    } catch {
      throw new Error('Invalid starting FEN in PGN')
    }
    const startingPositionId = positionIdFromFen(chess.fen())
    if (startingPositionId !== INITIAL_POSITION_ID && !positions[startingPositionId]) {
      throw new Error('PGN starts from a position not present in the current graph')
    }
    ensurePosition(chess.fen())

    const visitSequence = (
      startIndex: number,
      board: Chess,
      variation: boolean
    ): { index: number; lastMoveSourceFen: string | null } => {
      let index = startIndex
      let lastMoveSourceFen: string | null = null

      while (index < game.tokens.length) {
        const token = game.tokens[index]
        if (token.type === 'variation-end') {
          if (!variation) throw new Error('Unexpected closing PGN variation')
          return { index: index + 1, lastMoveSourceFen }
        }

        if (token.type === 'variation-start') {
          const branchFen = lastMoveSourceFen || board.fen()
          const branchBoard = new Chess(branchFen)
          const branch = visitSequence(index + 1, branchBoard, true)
          index = branch.index
          continue
        }

        index++
        if (token.type === 'comment') {
          addPositionComment(board.fen(), token.value)
          continue
        }
        if (token.type !== 'word') continue
        const san = normalizeMoveToken(token.value)
        if (!san) continue

        const sourceFen = board.fen()
        let move
        try {
          move = board.move(san)
        } catch {
          throw new Error(`Invalid move in PGN: ${san}`)
        }
        if (!move) throw new Error(`Invalid move in PGN: ${san}`)
        movesParsed++

        lastMoveSourceFen = sourceFen
        const sourceId = ensurePosition(sourceFen)
        importedSourcePositionIds.add(sourceId)
        const targetId = ensurePosition(board.fen())
        const source = positions[sourceId]
        const uci = `${move.from}${move.to}${move.promotion || ''}`
        const existingMove = source.moves.find(candidate => candidate.uci === uci)

        if (existingMove && existingMove.targetPositionId !== targetId) {
          throw new Error(`Move "${uci}" points to an inconsistent position`)
        }
        if (!existingMove) {
          positions[sourceId] = {
            ...source,
            moves: [
              ...source.moves,
              {
                san: move.san,
                uci,
                targetPositionId: targetId,
                isMainLine: source.moves.length === 0
              }
            ]
          }
          movesAdded++
        }
        addMoveTag(sourceId, uci)
      }

      if (variation) throw new Error('Unclosed PGN variation')
      return { index, lastMoveSourceFen }
    }

    visitSequence(0, chess, false)
  }

  for (const game of games) {
    if (game.tokens.some(token => token.type === 'word' && normalizeMoveToken(token.value))) {
      importGame(game)
    }
  }

  if (movesParsed === 0) throw new Error('No moves found in PGN file')

  const collapsedMoveTreeNodes = new Set(state.collapsedMoveTreeNodes)
  if (Object.keys(positions).length > LARGE_GRAPH_POSITION_THRESHOLD) {
    for (const sourceId of importedSourcePositionIds) {
      if (positions[sourceId].moves.length > 1) {
        collapsedMoveTreeNodes.add(sourceId)
      }
    }
  }

  logPerformanceMetric('pgn-import', {
    source: sourceName,
    positionsAdded: addedPositionIds.size,
    movesAdded,
    movesParsed,
    elapsedMs: Number((performance.now() - startedAt).toFixed(1))
  })

  return {
    state: {
      ...state,
      positions,
      moveTags,
      collapsedMoveTreeNodes: [...collapsedMoveTreeNodes],
      tags: [...state.tags, tag]
    },
    positionsAdded: addedPositionIds.size,
    movesAdded,
    tagName
  }
}
