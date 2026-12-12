import { describe, expect, it, vi } from 'vitest'
import { playIncorrectMoveSound, playMoveSound } from './moveSound'

describe('playMoveSound', () => {
  it('uses distinct synthesized tones for moves and captures', () => {
    const oscillators: Array<{
      type: string
      frequency: {
        setValueAtTime: ReturnType<typeof vi.fn>
        exponentialRampToValueAtTime: ReturnType<typeof vi.fn>
      }
      connect: ReturnType<typeof vi.fn>
      start: ReturnType<typeof vi.fn>
      stop: ReturnType<typeof vi.fn>
    }> = []
    const context = {
      currentTime: 1,
      state: 'running',
      destination: {},
      createOscillator: vi.fn(() => {
        const oscillator = {
          type: 'sine',
          frequency: {
            setValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn()
          },
          connect: vi.fn(),
          start: vi.fn(),
          stop: vi.fn()
        }
        oscillators.push(oscillator)
        return oscillator
      }),
      createGain: vi.fn(() => ({
        gain: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn()
        },
        connect: vi.fn()
      }))
    }
    vi.stubGlobal(
      'AudioContext',
      vi.fn(function AudioContextMock() {
        return context
      })
    )

    playMoveSound(false)
    playMoveSound(true)
    playIncorrectMoveSound()

    expect(oscillators).toHaveLength(3)
    expect(oscillators[0].type).toBe('sine')
    expect(oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(620, 1)
    expect(oscillators[1].type).toBe('triangle')
    expect(oscillators[1].frequency.setValueAtTime).toHaveBeenCalledWith(280, 1)
    expect(oscillators[2].type).toBe('square')
    expect(oscillators[2].frequency.setValueAtTime).toHaveBeenCalledWith(180, 1.1)
    expect(oscillators[0].start).toHaveBeenCalledWith(1)
    expect(oscillators[1].stop.mock.calls[0][0]).toBeCloseTo(1.14)
    expect(oscillators[2].stop.mock.calls[0][0]).toBeCloseTo(1.32)
  })
})
