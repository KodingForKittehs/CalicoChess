import { expect, test, type Page } from '@playwright/test'

const appPath = '/CalicoChess/'
const initialPositionId = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR|w|KQkq|-'

async function seedTwoMoves(page: Page) {
  await page.goto(appPath)
  await page.evaluate(initialPositionId => {
    localStorage.clear()
    localStorage.setItem('calicoChessGraphState', JSON.stringify({
      version: '1.0.0',
      preferences: {},
      positions: {
        [initialPositionId]: {
          id: initialPositionId,
          fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
          moves: [
            { san: 'e4', uci: 'e2e4', targetPositionId: 'after-e4' },
            { san: 'd4', uci: 'd2d4', targetPositionId: 'after-d4' }
          ]
        },
        'after-e4': {
          id: 'after-e4',
          fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1',
          moves: []
        },
        'after-d4': {
          id: 'after-d4',
          fen: 'rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq d3 0 1',
          moves: []
        }
      },
      tags: [],
      positionTags: {},
      moveTags: {},
      reviewSchedule: {},
      collapsedMoveTreeNodes: [],
      currentPositionId: initialPositionId,
      lastModified: new Date().toISOString()
    }))
  }, initialPositionId)
  await page.reload()
}

test('previews and persists reordered moves in Details', async ({ page }) => {
  await seedTwoMoves(page)
  await page.getByRole('tab', { name: 'Details' }).click()

  const outgoingMoves = page.locator(
    '.position-edges section[aria-labelledby="outgoing-edges-heading"] .reorderable-edge-entry'
  )
  await expect(outgoingMoves).toHaveText(['e4', 'd4'])
  await page.evaluate(() => {
    document.documentElement.dataset.reorderTransitions = '0'
    document.querySelectorAll('.reorderable-edge-entry').forEach(entry => {
      entry.addEventListener('transitionrun', () => {
        document.documentElement.dataset.reorderTransitions = String(
          Number(document.documentElement.dataset.reorderTransitions) + 1
        )
      })
    })
  })

  await outgoingMoves.nth(0).dragTo(outgoingMoves.nth(1))

  await expect(outgoingMoves).toHaveText(['d4', 'e4'])
  await expect.poll(() => page.evaluate(initialPositionId => {
    const state = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
    return state.positions[initialPositionId].moves.map((move: { uci: string }) => move.uci)
  }, initialPositionId)).toEqual(['d2d4', 'e2e4'])
  expect(Number(await page.locator('html').getAttribute('data-reorder-transitions'))).toBeGreaterThan(0)

  await page.getByRole('tab', { name: 'Move Tree' }).click()
  await expect(page.getByRole('treeitem').first()).toContainText('d4')
})

test('previews and persists reordered moves in the next-position chooser', async ({ page }) => {
  await seedTwoMoves(page)
  await page.getByTitle('Forward to next position').click()

  const dialog = page.getByRole('dialog', { name: 'Choose a next position' })
  const choices = dialog.locator('.move-selection-choice')
  await expect(choices).toHaveText(['e4', 'd4'])
  await page.evaluate(() => {
    document.documentElement.dataset.reorderTransitions = '0'
    document.querySelectorAll('.move-selection-choice').forEach(choice => {
      choice.addEventListener('transitionrun', () => {
        document.documentElement.dataset.reorderTransitions = String(
          Number(document.documentElement.dataset.reorderTransitions) + 1
        )
      })
    })
  })

  await choices.nth(0).dragTo(choices.nth(1))

  await expect(choices).toHaveText(['d4', 'e4'])
  await expect.poll(() => page.evaluate(initialPositionId => {
    const state = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
    return state.positions[initialPositionId].moves.map((move: { uci: string }) => move.uci)
  }, initialPositionId)).toEqual(['d2d4', 'e2e4'])
  expect(Number(await page.locator('html').getAttribute('data-reorder-transitions'))).toBeGreaterThan(0)

  await choices.first().click()
  await expect.poll(() => page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('calicoChessGraphState') || '{}')
    return state.currentPositionId
  })).toBe('after-d4')
})
