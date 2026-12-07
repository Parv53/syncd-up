import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

const WHEEL_COLORS = [
  '#2f6157', // Deep sage teal
  '#d9534f', // Coral red
  '#2b7bbb', // Royal blue
  '#e6a119', // Warm gold
  '#3b8c6e', // Emerald green
  '#7c5cbf', // Soft violet
  '#e0733a', // Tangerine
  '#1f8a99', // Ocean cyan
]

const CONFETTI_COLORS = [
  '#2f6157',
  '#f59e0b',
  '#ef4444',
  '#3b82f6',
  '#10b981',
  '#8b5cf6',
  '#ec4899',
  '#f97316',
]

const CELEBRATION_EMOJIS = [
  { char: '🎉', left: '5%', delay: '0s', duration: '2.5s' },
  { char: '🥳', left: '14%', delay: '0.1s', duration: '2.5s' },
  { char: '✨', left: '23%', delay: '0.05s', duration: '2.4s' },
  { char: '🎊', left: '32%', delay: '0.15s', duration: '2.45s' },
  { char: '🏆', left: '41%', delay: '0.08s', duration: '2.5s' },
  { char: '⭐', left: '50%', delay: '0.18s', duration: '2.4s' },
  { char: '🎉', left: '59%', delay: '0.04s', duration: '2.5s' },
  { char: '🥳', left: '68%', delay: '0.12s', duration: '2.48s' },
  { char: '✨', left: '77%', delay: '0.06s', duration: '2.45s' },
  { char: '🎊', left: '86%', delay: '0.14s', duration: '2.46s' },
  { char: '🏆', left: '94%', delay: '0.09s', duration: '2.5s' },
]

function XMarkIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  )
}

function getContrastText(hex) {
  const clean = hex.replace('#', '')
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return luminance > 0.62 ? '#1b292d' : '#ffffff'
}

function playTickSound(audioCtxRef) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioCtx()
    }
    const ctx = audioCtxRef.current
    if (ctx.state === 'suspended') ctx.resume()

    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(620, ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(210, ctx.currentTime + 0.035)

    gain.gain.setValueAtTime(0.08, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.035)

    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.04)
  } catch {
    // Ignore audio errors if blocked by browser autoplay policy
  }
}

function playWinSound(audioCtxRef) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioCtx()
    }
    const ctx = audioCtxRef.current
    if (ctx.state === 'suspended') ctx.resume()

    const notes = [523.25, 659.25, 783.99, 1046.5] // C5, E5, G5, C6
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      const start = ctx.currentTime + idx * 0.075
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, start)

      gain.gain.setValueAtTime(0.001, start)
      gain.gain.linearRampToValueAtTime(0.11, start + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.34)

      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(start)
      osc.stop(start + 0.36)
    })
  } catch {
    // Ignore audio errors
  }
}

function CelebrationLayer() {
  const canvasRef = useRef(null)
  const [finished, setFinished] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const DURATION_MS = 2600
    const startTime = performance.now()
    let animId = null

    const resize = () => {
      canvas.width = window.innerWidth
      canvas.height = window.innerHeight
    }
    resize()
    window.addEventListener('resize', resize)

    const pieces = Array.from({ length: 160 }, () => ({
      x: Math.random() * canvas.width,
      y: -20 - Math.random() * canvas.height * 0.5,
      w: 8 + Math.random() * 7,
      h: 4 + Math.random() * 6,
      color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
      vx: (Math.random() - 0.5) * 3.6,
      vy: 2.5 + Math.random() * 3.8,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.16,
      wobble: Math.random() * Math.PI * 2,
      wobbleSpeed: 0.04 + Math.random() * 0.05,
    }))

    const render = (now) => {
      const elapsed = now - startTime
      if (elapsed >= DURATION_MS) {
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        setFinished(true)
        return
      }

      const fadeRemaining = DURATION_MS - elapsed
      const alpha = fadeRemaining < 400 ? Math.max(0, fadeRemaining / 400) : 1

      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.globalAlpha = alpha

      pieces.forEach((p) => {
        p.wobble += p.wobbleSpeed
        p.x += p.vx + Math.sin(p.wobble) * 1.1
        p.y += p.vy
        p.rot += p.vRot

        if (p.y > canvas.height + 24) {
          p.y = -16
          p.x = Math.random() * canvas.width
        }

        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate(p.rot)
        ctx.fillStyle = p.color
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h)
        ctx.restore()
      })

      ctx.globalAlpha = 1
      animId = requestAnimationFrame(render)
    }

    animId = requestAnimationFrame(render)

    return () => {
      if (animId) cancelAnimationFrame(animId)
      window.removeEventListener('resize', resize)
    }
  }, [])

  if (finished) return null

  return (
    <div className="wheel-celebration-layer" aria-hidden="true">
      <canvas ref={canvasRef} className="wheel-confetti-canvas" />
      <div className="wheel-emoji-burst">
        {CELEBRATION_EMOJIS.map((item, idx) => (
          <span
            key={idx}
            className="wheel-floating-emoji"
            style={{
              left: item.left,
              animationDelay: item.delay,
              animationDuration: item.duration,
              animationIterationCount: 1,
              animationFillMode: 'forwards',
            }}
          >
            {item.char}
          </span>
        ))}
      </div>
    </div>
  )
}

export default function SpinWheelModal({
  isOpen = true,
  onClose,
  initialEntries,
  initialItems,
  items,
  onAnnounce,
  onWinner,
  onResult,
  onSpinResult,
  onSpinComplete,
  onSendMessage,
}) {
  const buildDefaultText = useCallback(() => {
    const preset = initialEntries || initialItems || items
    if (Array.isArray(preset) && preset.length > 0) {
      return preset
        .map((item) => (typeof item === 'string' ? item : item?.name || item?.title || ''))
        .filter(Boolean)
        .join('\n')
    }
    return 'Task 1\nTask 2\nTask 3\nTask 4'
  }, [initialEntries, initialItems, items])

  const [assignee, setAssignee] = useState('')
  const [rawText, setRawText] = useState(() => buildDefaultText())
  const [isSpinning, setIsSpinning] = useState(false)
  const [winner, setWinner] = useState(null)

  const canvasRef = useRef(null)
  const rotationRef = useRef(0)
  const animFrameRef = useRef(null)
  const lastSliceIndexRef = useRef(-1)
  const audioCtxRef = useRef(null)
  const initializedRef = useRef(false)

  const announceCallback =
    onAnnounce || onWinner || onResult || onSpinResult || onSpinComplete || onSendMessage

  const assigneeRef = useRef(assignee)
  assigneeRef.current = assignee

  const announceCallbackRef = useRef(announceCallback)
  announceCallbackRef.current = announceCallback

  useEffect(() => {
    if (!isOpen) {
      initializedRef.current = false
      return
    }
    if (!initializedRef.current) {
      initializedRef.current = true
      setWinner(null)
      setRawText((prev) => (prev.trim() ? prev : buildDefaultText()))
    }
  }, [isOpen, buildDefaultText])

  const entries = useMemo(() => {
    return rawText
      .split('\n')
      .map((line, lineIndex) => ({
        lineIndex,
        text: line.trim(),
      }))
      .filter((item) => item.text.length > 0)
  }, [rawText])

  const getSliceIndexAtPointer = useCallback((angleRad, count) => {
    if (count <= 0) return -1
    const twoPi = Math.PI * 2
    const sliceArc = twoPi / count
    const normalized = (((-angleRad) % twoPi) + twoPi) % twoPi
    return Math.floor(normalized / sliceArc) % count
  }, [])

  const drawWheel = useCallback(
    (angleRad) => {
      const canvas = canvasRef.current
      if (!canvas) return
      const ctx = canvas.getContext('2d')
      if (!ctx) return

      const dpr = window.devicePixelRatio || 1
      const displaySize = canvas.clientWidth || 360
      if (canvas.width !== displaySize * dpr || canvas.height !== displaySize * dpr) {
        canvas.width = displaySize * dpr
        canvas.height = displaySize * dpr
      }

      ctx.save()
      ctx.scale(dpr, dpr)
      ctx.clearRect(0, 0, displaySize, displaySize)

      const cx = displaySize / 2
      const cy = displaySize / 2
      const radius = displaySize / 2 - 10

      ctx.beginPath()
      ctx.arc(cx, cy, radius + 4, 0, Math.PI * 2)
      ctx.fillStyle = '#e2e8e2'
      ctx.fill()

      if (entries.length === 0) {
        ctx.beginPath()
        ctx.arc(cx, cy, radius, 0, Math.PI * 2)
        ctx.fillStyle = '#f4f7f4'
        ctx.fill()
        ctx.lineWidth = 2
        ctx.strokeStyle = '#d7e0d7'
        ctx.stroke()

        ctx.fillStyle = '#7c8987'
        ctx.font = '600 13px Inter, system-ui, sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText('Type entries on the right to spin', cx, cy)
        ctx.restore()
        return
      }

      const sliceArc = (Math.PI * 2) / entries.length
      const fontSize = Math.max(11, Math.min(18, Math.floor(240 / Math.max(entries.length, 6))))

      entries.forEach((entry, idx) => {
        const startAngle = angleRad + idx * sliceArc
        const endAngle = startAngle + sliceArc
        const midAngle = startAngle + sliceArc / 2
        const fill = WHEEL_COLORS[idx % WHEEL_COLORS.length]

        ctx.beginPath()
        ctx.moveTo(cx, cy)
        ctx.arc(cx, cy, radius, startAngle, endAngle)
        ctx.closePath()
        ctx.fillStyle = fill
        ctx.fill()

        ctx.lineWidth = entries.length > 1 ? 1.5 : 0
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)'
        ctx.stroke()

        ctx.save()
        ctx.translate(cx, cy)
        ctx.rotate(midAngle)
        ctx.textAlign = 'right'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = getContrastText(fill)
        ctx.font = `700 ${fontSize}px Inter, system-ui, sans-serif`

        const maxLabelWidth = radius - 52
        let label = entry.text
        if (ctx.measureText(label).width > maxLabelWidth) {
          while (label.length > 1 && ctx.measureText(`${label}…`).width > maxLabelWidth) {
            label = label.slice(0, -1)
          }
          label = `${label}…`
        }
        ctx.fillText(label, radius - 16, 0)
        ctx.restore()
      })

      ctx.beginPath()
      ctx.arc(cx, cy, radius, 0, Math.PI * 2)
      ctx.lineWidth = 3
      ctx.strokeStyle = '#ffffff'
      ctx.stroke()

      ctx.restore()
    },
    [entries],
  )

  useEffect(() => {
    if (isOpen) {
      drawWheel(rotationRef.current)
    }
  }, [isOpen, drawWheel])

  useEffect(() => {
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current)
    }
  }, [])

  const handleSpin = useCallback(() => {
    if (isSpinning || entries.length === 0) return

    setWinner(null)
    setIsSpinning(true)

    const startAngle = rotationRef.current
    const extraSpins = 6 + Math.floor(Math.random() * 4)
    const randomOffset = Math.random() * Math.PI * 2
    const targetAngle = startAngle + extraSpins * Math.PI * 2 + randomOffset
    const duration = 4600
    const startTime = performance.now()

    lastSliceIndexRef.current = getSliceIndexAtPointer(startAngle, entries.length)

    const step = (now) => {
      const elapsed = now - startTime
      const t = Math.min(1, elapsed / duration)
      const eased = 1 - Math.pow(1 - t, 5)
      const currentAngle = startAngle + (targetAngle - startAngle) * eased

      rotationRef.current = currentAngle
      drawWheel(currentAngle)

      const currentSlice = getSliceIndexAtPointer(currentAngle, entries.length)
      if (currentSlice !== lastSliceIndexRef.current) {
        lastSliceIndexRef.current = currentSlice
        playTickSound(audioCtxRef)
      }

      if (t < 1) {
        animFrameRef.current = requestAnimationFrame(step)
      } else {
        setIsSpinning(false)
        const winningIdx = getSliceIndexAtPointer(currentAngle, entries.length)
        const chosen = entries[winningIdx] || null
        setWinner(chosen)

        if (chosen) {
          playWinSound(audioCtxRef)
          const person = assigneeRef.current.trim()
          const announcement = person
            ? `🎡 Spin the Wheel: "${chosen.text}" was assigned to ${person}!`
            : `🎡 Spin the Wheel: "${chosen.text}" was selected!`

          if (typeof announceCallbackRef.current === 'function') {
            announceCallbackRef.current(announcement, {
              winner: chosen.text,
              assignee: person || null,
            })
          }
        }
      }
    }

    animFrameRef.current = requestAnimationFrame(step)
  }, [isSpinning, entries, getSliceIndexAtPointer, drawWheel])

  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault()
        handleSpin()
      } else if (e.key === 'Escape') {
        if (winner) {
          setWinner(null)
        } else if (!isSpinning && onClose) {
          onClose()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen, handleSpin, winner, isSpinning, onClose])

  const handleShuffle = () => {
    if (isSpinning || entries.length < 2) return
    const arr = entries.map((e) => e.text)
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
        ;[arr[i], arr[j]] = [arr[j], arr[i]]
    }
    setRawText(arr.join('\n'))
  }

  const handleRemoveSingle = () => {
    if (!winner) return
    const lines = rawText.split('\n')
    lines.splice(winner.lineIndex, 1)
    setRawText(lines.join('\n'))
    setWinner(null)
  }

  const handleRemoveAllInstances = () => {
    if (!winner) return
    const target = winner.text.trim().toLowerCase()
    const remaining = rawText
      .split('\n')
      .filter((line) => line.trim().toLowerCase() !== target)
    setRawText(remaining.join('\n'))
    setWinner(null)
  }

  const trimmedAssignee = assignee.trim()

  if (!isOpen) return null

  return (
    <div
      className="modal-backdrop"
      onMouseDown={() => {
        if (!isSpinning && onClose) onClose()
      }}
    >
      <div
        className="modal modal-wheel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="spin-wheel-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="wheel-modal-header">
          <div>
            <h2 id="spin-wheel-title">Spin the Wheel</h2>
            <p>Enter any names, tasks, or choices below—one per line—and click the wheel to spin.</p>
          </div>
          <button
            type="button"
            className="wheel-close-btn"
            disabled={isSpinning}
            onClick={onClose}
            aria-label="Close"
            title="Close"
          >
            <XMarkIcon />
          </button>
        </div>

        <div className="wheel-layout">
          {/* Left: Interactive Wheel Canvas */}
          <div className="wheel-stage">
            <div className="wheel-canvas-wrap">
              <canvas
                ref={canvasRef}
                className={`wheel-canvas ${isSpinning ? 'spinning' : ''}`}
                onClick={handleSpin}
                title="Click to spin (Ctrl + Enter)"
              />
              <button
                type="button"
                className="wheel-center-hub"
                disabled={isSpinning || entries.length === 0}
                onClick={handleSpin}
              >
                {isSpinning ? '...' : 'SPIN'}
              </button>
              <div className="wheel-pointer" aria-hidden="true" />
            </div>
            <div className="wheel-stage-hint">
              Click the wheel or press <strong>Ctrl + Enter</strong> to spin
            </div>
          </div>

          {/* Right: Optional Assignee + Entries Editor */}
          <div className="wheel-right-column">
            <div className="wheel-assignee-box">
              <label className="wheel-assignee-label" htmlFor="wheel-assignee-input">
                Person to assign <span>(optional)</span>
              </label>
              <input
                id="wheel-assignee-input"
                type="text"
                className="field-input wheel-assignee-input"
                value={assignee}
                disabled={isSpinning}
                onChange={(e) => setAssignee(e.target.value)}
                placeholder="e.g. Enter person's name..."
              />
            </div>

            <div className="wheel-editor-panel">
              <div className="wheel-editor-toolbar">
                <div className="wheel-toolbar-actions">
                  <button
                    type="button"
                    className="secondary-button"
                    style={{ padding: '7px 11px', fontSize: 12 }}
                    disabled={isSpinning || entries.length < 2}
                    onClick={handleShuffle}
                    title="Shuffle entries"
                  >
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <polyline points="16 3 21 3 21 8" />
                      <line x1="4" y1="20" x2="21" y2="3" />
                      <polyline points="21 16 21 21 16 21" />
                      <line x1="15" y1="15" x2="21" y2="21" />
                      <line x1="4" y1="4" x2="9" y2="9" />
                    </svg>
                    Shuffle
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    style={{ padding: '7px 11px', fontSize: 12 }}
                    disabled={isSpinning || rawText.length === 0}
                    onClick={() => setRawText('')}
                    title="Clear all entries"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <textarea
                className="wheel-entries-textarea"
                value={rawText}
                disabled={isSpinning}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={'Enter items here, one per line...\ne.g.\nTask 1\nTask 2\nTask 3\nTask 4'}
                aria-label="Wheel entries"
              />
              <p className="wheel-editor-note">
                Tip: Write the same item on multiple lines to give it a higher chance of winning.
              </p>
            </div>
          </div>
        </div>

        {/* Full-Screen Confetti & Emojis via Portal */}
        {winner && typeof document !== 'undefined' && createPortal(<CelebrationLayer />, document.body)}

        {/* Winner Result Popup */}
        {winner && (
          <div className="wheel-winner-overlay" onMouseDown={() => setWinner(null)}>
            <div
              className="wheel-winner-card"
              role="dialog"
              aria-modal="true"
              aria-labelledby="wheel-winner-heading"
              onMouseDown={(e) => e.stopPropagation()}
            >
              <div className="wheel-winner-header">
                <span id="wheel-winner-heading">🎉 We have a winner! 🎉</span>
                <button
                  type="button"
                  className="wheel-winner-x"
                  onClick={() => setWinner(null)}
                  aria-label="Close winner popup"
                  title="Close"
                >
                  <XMarkIcon />
                </button>
              </div>

              <div className="wheel-winner-body">
                {trimmedAssignee && (
                  <div className="wheel-winner-assignee">
                    Assigned to <strong>{trimmedAssignee}</strong>
                  </div>
                )}
                <div className="wheel-winner-value">{winner.text}</div>
              </div>

              <div className="wheel-winner-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setWinner(null)}
                >
                  Close
                </button>
                <button
                  type="button"
                  className="primary-button"
                  onClick={handleRemoveSingle}
                >
                  Remove
                </button>
                <button
                  type="button"
                  className="danger-button"
                  onClick={handleRemoveAllInstances}
                >
                  Remove All Instances
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}