// Tiny synthesized sound effects (Web Audio): no audio files, works offline.

export type Sfx = 'tap' | 'step' | 'turn' | 'collect' | 'fall' | 'bump' | 'win' | 'fail' | 'teleport' | 'slide'

let ctx: AudioContext | null = null
let muted = false

export const setMuted = (m: boolean) => {
  muted = m
}

function audio(): AudioContext | null {
  if (muted) return null
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    ctx ??= new Ctor()
    if (ctx.state === 'suspended') void ctx.resume()
    return ctx
  } catch {
    return null
  }
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', gain = 0.15, to?: number) {
  const a = audio()
  if (!a) return
  const t = a.currentTime + start
  const osc = a.createOscillator()
  const g = a.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t)
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  osc.connect(g).connect(a.destination)
  osc.start(t)
  osc.stop(t + dur + 0.02)
}

export function play(sfx: Sfx) {
  switch (sfx) {
    case 'tap':
      return tone(660, 0, 0.06, 'triangle', 0.08)
    case 'step':
      return tone(320, 0, 0.08, 'triangle', 0.1, 260)
    case 'turn':
      return tone(440, 0, 0.08, 'sine', 0.08, 560)
    case 'slide':
      return tone(900, 0, 0.18, 'sine', 0.05, 600)
    case 'collect':
      tone(784, 0, 0.09, 'square', 0.06)
      return tone(1175, 0.08, 0.14, 'square', 0.06)
    case 'teleport':
      return tone(300, 0, 0.3, 'sine', 0.1, 1200)
    case 'fall':
      return tone(600, 0, 0.45, 'sine', 0.14, 120)
    case 'bump':
      return tone(110, 0, 0.18, 'sawtooth', 0.12, 70)
    case 'fail':
      tone(392, 0, 0.16, 'triangle', 0.12)
      return tone(311, 0.15, 0.3, 'triangle', 0.12)
    case 'win':
      ;[523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.22, 'triangle', 0.12))
      return
  }
}
