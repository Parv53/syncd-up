// Short two-tone "ding" played for new messages, generated in the browser (no audio file needed).
// Browsers only allow sound after the user has interacted with the page once; until then the
// sound is skipped silently.
let audioCtx = null

function getContext() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return null
    audioCtx = new Ctx()
  }
  return audioCtx
}

// Unlock audio on the first click / key press.
if (typeof window !== 'undefined') {
  const unlock = () => {
    const ctx = getContext()
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {})
    window.removeEventListener('pointerdown', unlock)
    window.removeEventListener('keydown', unlock)
  }
  window.addEventListener('pointerdown', unlock)
  window.addEventListener('keydown', unlock)
}

export function playNotificationSound() {
  try {
    const ctx = getContext()
    if (!ctx || ctx.state !== 'running') return
    const start = ctx.currentTime
    ;[
      { freq: 880, at: 0 },
      { freq: 1318.5, at: 0.12 },
    ].forEach(({ freq, at }) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      gain.gain.setValueAtTime(0.0001, start + at)
      gain.gain.exponentialRampToValueAtTime(0.18, start + at + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + at + 0.28)
      osc.connect(gain).connect(ctx.destination)
      osc.start(start + at)
      osc.stop(start + at + 0.3)
    })
  } catch {
    // Sound is a nicety; never break the page because of it.
  }
}
