import { expect, test } from '@playwright/test'

test('keeps the board and move explorer within a phone-sized viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/CalicoChess/')

  const layout = await page.evaluate(() => {
    const board = document.querySelector('.chessboard-container')
    const explorer = document.querySelector('.move-explorer')
    if (!board || !explorer) throw new Error('Expected the board and move explorer to render')

    return {
      documentWidth: document.documentElement.scrollWidth,
      viewportWidth: window.innerWidth,
      boardRight: board.getBoundingClientRect().right,
      explorerRight: explorer.getBoundingClientRect().right,
      boardBottom: board.getBoundingClientRect().bottom,
      explorerTop: explorer.getBoundingClientRect().top
    }
  })

  expect(layout.documentWidth).toBeLessThanOrEqual(layout.viewportWidth)
  expect(layout.boardRight).toBeLessThanOrEqual(layout.viewportWidth)
  expect(layout.explorerRight).toBeLessThanOrEqual(layout.viewportWidth)
  expect(layout.explorerTop).toBeGreaterThan(layout.boardBottom)
})
