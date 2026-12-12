import { afterEach, describe, expect, it, vi } from 'vitest'
import { logPerformanceMetric } from './performanceMetrics'

describe('logPerformanceMetric', () => {
  afterEach(() => {
    window.history.replaceState(null, '', '/')
    vi.restoreAllMocks()
  })

  it('does not log unless the performance query parameter is enabled', () => {
    const consoleInfo = vi.spyOn(console, 'info').mockImplementation(() => {})

    logPerformanceMetric('state-save', { totalMs: 1 })

    expect(consoleInfo).not.toHaveBeenCalled()
  })

  it('logs structured metrics when enabled in the page URL', () => {
    const consoleInfo = vi.spyOn(console, 'info').mockImplementation(() => {})
    window.history.replaceState(null, '', '/?calicoPerf=1')

    logPerformanceMetric('state-save', { totalMs: 12.5 })

    expect(consoleInfo).toHaveBeenCalledWith(
      '[CalicoChess performance] state-save',
      { totalMs: 12.5 }
    )
  })
})
