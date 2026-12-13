import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const appPath = '/CalicoChess/'
const appUrl = `http://127.0.0.1:4173${appPath}`
const browserOptions = {
  headless: process.env.PLAYWRIGHT_HEADLESS !== '0',
  viewport: { width: 1440, height: 1000 }
}

async function dragPiece(page: Page, from: string, to: string, boardSelector = '.main-content') {
  const board = page.locator(boardSelector)
  const source = board.locator(`[data-square="${from}"]`)
  const target = board.locator(`[data-square="${to}"]`)
  const sourceBox = await source.boundingBox()
  const targetBox = await target.boundingBox()

  expect(sourceBox).not.toBeNull()
  expect(targetBox).not.toBeNull()
  if (!sourceBox || !targetBox) throw new Error(`Could not find board squares ${from} and ${to}`)

  await page.mouse.move(sourceBox.x + sourceBox.width / 2, sourceBox.y + sourceBox.height / 2)
  await page.mouse.down()
  await page.mouse.move(targetBox.x + targetBox.width / 2, targetBox.y + targetBox.height / 2, { steps: 8 })
  await page.mouse.up()
}

async function movePiece(page: Page, from: string, to: string, san: string) {
  await dragPiece(page, from, to)
  await expect(page.locator('.move-explorer .current-position'))
    .toHaveAttribute('aria-label', new RegExp(`position after ${san}`, 'i'))
}

async function tagPositionAfterC3(page: Page) {
  await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
    const whiteTag = state.tags.find((tag: { name: string }) => tag.name === 'white')
    const studyPosition = Object.values(state.positions).find(
      (position: { moves: Array<{ san: string }> }) => position.moves.some(move => move.san === 'c3')
    ) as { id: string } | undefined

    if (!whiteTag || !studyPosition) throw new Error('Could not find the c3 study position or tag')
    state.positionTags = { [studyPosition.id]: [whiteTag.id] }
    localStorage.setItem('calicoChessGraphState', JSON.stringify(state))
  })
}

async function addTaggedSicilianOpening(page: Page) {
  await page.goto(appPath)
  await page.evaluate(() => localStorage.clear())
  await page.reload()

  await page.getByRole('button', { name: 'Manage Tags' }).click()
  await page.getByLabel('Name:').fill('white')
  await page.getByRole('button', { name: 'Create Tag' }).click()
  await page.locator('.tag-manager .close-button').click()

  await movePiece(page, 'e2', 'e4', 'e4')
  await movePiece(page, 'c7', 'c5', 'c5')
  await movePiece(page, 'g1', 'f3', 'Nf3')
  await movePiece(page, 'd7', 'd6', 'd6')

  await movePiece(page, 'c2', 'c3', 'c3')
  await tagPositionAfterC3(page)
}

test('persists the tagged opening across a full browser restart', async ({ browser }) => {
  test.setTimeout(60_000)
  const userDataDir = await mkdtemp(join(tmpdir(), 'calico-chess-e2e-'))
  let context: BrowserContext | undefined

  try {
    context = await browser.browserType().launchPersistentContext(userDataDir, browserOptions)
    let page = context.pages()[0] || await context.newPage()
    await addTaggedSicilianOpening(page)

    const storedGraph = await page.evaluate(() => {
      const state = JSON.parse(localStorage.getItem('calicoChessGraphState') || 'null')
      return state && {
        tags: state.tags.map((tag: { name: string }) => tag.name),
        tagIds: state.tags.map((tag: { id: string }) => tag.id),
        assignedTagIds: Object.values(state.positionTags).flat(),
        moves: Object.values(state.positions).flatMap((position: { moves: Array<{ san: string }> }) =>
          position.moves.map(move => move.san)
        )
      }
    })
    expect(storedGraph.tags).toContain('white')
    expect(storedGraph.tagIds.some((id: string) => storedGraph.assignedTagIds.includes(id))).toBe(true)
    expect(storedGraph.moves).toEqual(expect.arrayContaining(['e4', 'c5', 'Nf3', 'd6', 'c3']))

    await context.close()
    context = await browser.browserType().launchPersistentContext(userDataDir, browserOptions)
    page = context.pages()[0] || await context.newPage()
    await page.goto(appUrl)

    await expect(page.locator('.move-explorer .current-position'))
      .toHaveAttribute('aria-label', /position after c3/i)
    await page.getByRole('tab', { name: 'Details' }).click()
    await expect(page.locator('.move-explorer .position-tags')).toBeVisible()
  } finally {
    await context?.close()
    await rm(userDataDir, { recursive: true, force: true })
  }
})

test('records a wrong answer, then accepts c3 when the tagged position is due again', async ({ page }) => {
  await addTaggedSicilianOpening(page)
  await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
    state.preferences.boardOrientation = 'black'
    localStorage.setItem('calicoChessGraphState', JSON.stringify(state))
  })
  await page.reload()
  await expect(page.locator('.move-explorer .current-position'))
    .toHaveAttribute('aria-label', /position after c3/i)

  await page.getByRole('button', { name: 'Study Positions' }).click()
  const studySetup = page.getByRole('dialog', { name: 'Choose tags to study' })
  await studySetup.getByRole('button', { name: 'white', exact: true }).click()
  await expect(studySetup).toContainText('1 positions due now')
  await studySetup.getByRole('button', { name: 'Start study' }).click()

  await expect(page.locator('.turn-indicator')).toHaveText('White to move')
  const rankOneTop = await page.locator('.study-session [data-square="a1"]')
    .evaluate(square => square.getBoundingClientRect().top)
  const rankEightTop = await page.locator('.study-session [data-square="a8"]')
    .evaluate(square => square.getBoundingClientRect().top)
  expect(rankOneTop).toBeGreaterThan(rankEightTop)

  await expect(page.locator('.study-panel-content'))
    .not.toContainText('Find any recorded move from this position.')
  await page.clock.setFixedTime(new Date('2026-01-01T00:00:00.000Z'))
  await dragPiece(page, 'd2', 'd4', '.study-session')
  await expect(page.locator('.study-result.failure')).toHaveText('Not in your repertoire. Recorded moves: c3')

  await page.clock.setFixedTime(new Date('2026-01-02T00:00:00.000Z'))
  await page.reload()
  await page.getByRole('button', { name: 'Study Positions' }).click()
  const nextStudySetup = page.getByRole('dialog', { name: 'Choose tags to study' })
  await nextStudySetup.getByRole('button', { name: 'white', exact: true }).click()
  await expect(nextStudySetup).toContainText('1 positions due now')
  await nextStudySetup.getByRole('button', { name: 'Start study' }).click()
  await expect(page.locator('.study-panel-content'))
    .not.toContainText('Find any recorded move from this position.')

  await dragPiece(page, 'c2', 'c3', '.study-session')
  await expect(page.locator('.study-result.success')).toHaveText('Correct!')
  await expect(page.locator('.study-statistics')).toHaveText('Attempts: 2 · Correct: 1 · Missed: 1')
})

test('persists navigation in large graphs through background compression', async ({ page }) => {
  const initialPositionId = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR|w|KQkq|-'
  const afterE4Id = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR|b|KQkq|e3'

  await page.goto(appPath)
  await page.evaluate(({ initialPositionId, afterE4Id }) => {
    const positions = Object.fromEntries(Array.from({ length: 14_000 }, (_, index) => {
      const id = `unused-${index}`
      return [id, {
        id,
        fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
        moves: []
      }]
    }))
    positions[initialPositionId] = {
      id: initialPositionId,
      fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      moves: [{ san: 'e4', uci: 'e2e4', targetPositionId: afterE4Id }]
    }
    positions[afterE4Id] = {
      id: afterE4Id,
      fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1',
      moves: []
    }

    localStorage.setItem('calicoChessGraphState', JSON.stringify({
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
        lockWindowResizing: false
      },
      positions,
      tags: [],
      positionTags: {},
      moveTags: {},
      reviewSchedule: {},
      collapsedMoveTreeNodes: [],
      currentPositionId: initialPositionId,
      lastModified: new Date().toISOString()
    }))
  }, { initialPositionId, afterE4Id })
  await page.reload()
  await page.waitForFunction(() =>
    localStorage.getItem('calicoChessGraphState')?.startsWith('lz:')
  )
  const previousSave = await page.evaluate(() => localStorage.getItem('calicoChessGraphState'))

  await page.getByRole('button', { name: /Move e4/ }).click()
  await expect(page.locator('.move-explorer .current-position'))
    .toHaveAttribute('aria-label', /position after e4/i)
  await page.waitForFunction(previousSave =>
    localStorage.getItem('calicoChessGraphState') !== previousSave,
  previousSave)

  await page.reload()
  await expect(page.locator('.move-explorer .current-position'))
    .toHaveAttribute('aria-label', /position after e4/i)
})
