let audioContext: AudioContext | null = null

function playTone(context: AudioContext, isCapture: boolean) {
  const startTime = context.currentTime
  const duration = isCapture ? 0.14 : 0.09
  const oscillator = context.createOscillator()
  const gain = context.createGain()

  oscillator.type = isCapture ? 'triangle' : 'sine'
  oscillator.frequency.setValueAtTime(isCapture ? 280 : 620, startTime)
  oscillator.frequency.exponentialRampToValueAtTime(
    isCapture ? 130 : 350,
    startTime + duration
  )
  gain.gain.setValueAtTime(0.0001, startTime)
  gain.gain.exponentialRampToValueAtTime(isCapture ? 0.16 : 0.1, startTime + 0.008)
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration)

  oscillator.connect(gain)
  gain.connect(context.destination)
  oscillator.start(startTime)
  oscillator.stop(startTime + duration)
}

function playBuzzer(context: AudioContext) {
  const startTime = context.currentTime + 0.1
  const duration = 0.22
  const oscillator = context.createOscillator()
  const gain = context.createGain()

  oscillator.type = 'square'
  oscillator.frequency.setValueAtTime(180, startTime)
  oscillator.frequency.exponentialRampToValueAtTime(115, startTime + duration)
  gain.gain.setValueAtTime(0.0001, startTime)
  gain.gain.exponentialRampToValueAtTime(0.18, startTime + 0.008)
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration)

  oscillator.connect(gain)
  gain.connect(context.destination)
  oscillator.start(startTime)
  oscillator.stop(startTime + duration)
}

function withAudioContext(play: (context: AudioContext) => void): void {
  if (typeof window === 'undefined' || typeof window.AudioContext === 'undefined') return

  try {
    if (!audioContext || audioContext.state === 'closed') {
      audioContext = new window.AudioContext()
    }

    const context = audioContext
    if (context.state === 'suspended') {
      void context.resume()
        .then(() => play(context))
        .catch(error => console.error('Failed to resume audio:', error))
      return
    }

    play(context)
  } catch (error) {
    console.error('Failed to play sound:', error)
  }
}

export function playMoveSound(isCapture: boolean): void {
  withAudioContext(context => playTone(context, isCapture))
}

export function playIncorrectMoveSound(): void {
  withAudioContext(playBuzzer)
}
