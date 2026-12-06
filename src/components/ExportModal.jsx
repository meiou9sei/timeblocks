import { useEffect, useRef, useState } from 'react'

const SLOT_COUNT = 48
const ROW_H = 24
const PAD = 24
const COL_W = 110
const COL_GAP = 16
const LABEL_W = 60
const RADIUS = 6
const SCALE = 2

const CHOICES = [
  { id: 'ideal',  label: 'Ideal' },
  { id: 'actual', label: 'Actual' },
  { id: 'both',   label: 'Both' },
]

function formatHour(slot, fmt) {
  const h24 = Math.floor(slot / 2) % 24
  if (fmt === '24h') return `${String(h24).padStart(2, '0')}:00`
  return `${h24 % 12 || 12} ${h24 < 12 ? 'AM' : 'PM'}`
}

function formatTime(slot, fmt) {
  const h24 = Math.floor(slot / 2) % 24
  const mins = slot % 2 ? '30' : '00'
  if (fmt === '24h') return `${String(h24).padStart(2, '0')}:${mins}`
  return `${h24 % 12 || 12}${slot % 2 ? ':30' : ''} ${h24 < 12 ? 'AM' : 'PM'}`
}

function isLight(hex) {
  if (!hex || hex.length < 7) return false
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  return (r * 299 + g * 587 + b * 114) / 1000 > 115
}

// Shortens text with an ellipsis until it fits maxW
function fitText(ctx, text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text
  let t = text
  while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1)
  return t + '…'
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

// Draws the schedule as colored blocks; block names and times are drawn on them only if exportShowText is on.
function drawSchedule(canvas, { tracks, getBlock, settings }) {
  const css = getComputedStyle(document.documentElement)
  const v = (name) => css.getPropertyValue(name).trim()
  const transparent = !!settings.exportTransparent
  const hideTimes = transparent || !!settings.exportHideTimes
  const pad = transparent ? 0 : PAD
  const fmt = settings.timeFormat ?? '12h'

  const first = 0
  const last = SLOT_COUNT
  const rows = SLOT_COUNT
  const labelW = hideTimes ? 0 : LABEL_W
  const showHeaders = !transparent && tracks.length > 1
  const headerH = showHeaders ? 28 : 0

  const width = pad * 2 + labelW + tracks.length * COL_W + (tracks.length - 1) * COL_GAP
  const height = pad * 2 + headerH + rows * ROW_H

  canvas.width = width * SCALE
  canvas.height = height * SCALE
  const ctx = canvas.getContext('2d')
  ctx.scale(SCALE, SCALE)

  if (!transparent) {
    ctx.fillStyle = v('--bg') || '#0c0c14'
    ctx.fillRect(0, 0, width, height)
  }

  const top = pad + headerH
  const font = v('--font') || 'monospace'

  tracks.forEach((track, ti) => {
    const x = pad + labelW + ti * (COL_W + COL_GAP)

    if (showHeaders) {
      ctx.fillStyle = v('--text-muted') || '#7878a0'
      ctx.font = `600 12px ${font}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(track.label, x + COL_W / 2, pad + headerH / 2 - 2)
    }

    // Track background + hour lines
    if (!transparent) {
      ctx.fillStyle = v('--bg-card') || '#12121e'
      roundRect(ctx, x, top, COL_W, rows * ROW_H, RADIUS)
      ctx.fill()
      ctx.strokeStyle = v('--grid-hour') || '#252540'
      ctx.lineWidth = 1
      for (let s = first + 2; s < last; s += 2) {
        const y = Math.round(top + (s - first) * ROW_H) + 0.5
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(x + COL_W, y)
        ctx.stroke()
      }
    }

    // Blocks
    for (const p of track.placed) {
      const block = getBlock(p.blockId)
      if (!block) continue
      const muted = settings.spotlightMode && !block.keepColor
      ctx.fillStyle = muted ? v('--muted-grey') || '#6b7280' : block.color
      const bx = x + 2
      const by = top + (p.startSlot - first) * ROW_H + 1
      const bw = COL_W - 4
      const bh = p.duration * ROW_H - 2
      roundRect(ctx, bx, by, bw, bh, RADIUS)
      ctx.fill()

      if (settings.exportShowText) {
        ctx.fillStyle = muted || !isLight(block.color) ? '#fff' : '#111'
        ctx.textAlign = 'left'
        ctx.textBaseline = 'top'
        ctx.font = `600 12px ${font}`
        ctx.fillText(fitText(ctx, block.name, bw - 16), bx + 8, by + 6)
        if (p.duration >= 2) {
          ctx.font = `10px ${font}`
          const range = `${formatTime(p.startSlot, fmt)} – ${formatTime(p.startSlot + p.duration, fmt)}`
          ctx.fillText(fitText(ctx, range, bw - 16), bx + 8, by + 22)
        }
      }
    }
  })

  if (!hideTimes) {
    ctx.fillStyle = v('--text-muted') || '#7878a0'
    ctx.font = `11px ${font}`
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    for (let s = first; s < last; s += 2) {
      ctx.fillText(formatHour(s, fmt), pad + labelW - 10, top + (s - first) * ROW_H + 8)
    }
  }
}

export default function ExportModal({ ideal, actual, getBlock, settings, onSettingsChange, onClose }) {
  const [choice, setChoice] = useState(null)
  const canvasRef = useRef(null)
  const mouseDownOnBackdrop = useRef(false)

  useEffect(() => {
    function onKey(e) { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => {
    if (!choice || !canvasRef.current) return
    const tracks = []
    if (choice !== 'actual') tracks.push({ label: 'IDEAL', placed: ideal })
    if (choice !== 'ideal') tracks.push({ label: 'ACTUAL', placed: actual })
    drawSchedule(canvasRef.current, { tracks, getBlock, settings })
  }, [choice, ideal, actual, getBlock, settings])

  function set(key, value) {
    onSettingsChange({ ...settings, [key]: value })
  }

  function handleDownload() {
    canvasRef.current?.toBlob(blob => {
      if (!blob) return
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `timeblocks-${choice}.png`
      a.click()
      URL.revokeObjectURL(url)
    }, 'image/png')
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={e => { mouseDownOnBackdrop.current = e.target === e.currentTarget }}
      onClick={e => { if (e.target === e.currentTarget && mouseDownOnBackdrop.current) onClose() }}
    >
      <div className="settings-modal export-modal">
        <div className="settings-modal-header">
          <span className="settings-modal-title">EXPORT IMAGE</span>
          <button className="settings-modal-close" onClick={onClose}>✕</button>
        </div>

        <div className="export-body">
          <div className="export-options">
            <div className="settings-row">
              <label className="settings-label">Background</label>
              <div className="toggle-group">
                <button className={`toggle-btn ${!settings.exportTransparent ? 'toggle-btn--active' : ''}`} onClick={() => set('exportTransparent', false)}>Themed</button>
                <button className={`toggle-btn ${settings.exportTransparent  ? 'toggle-btn--active' : ''}`} onClick={() => set('exportTransparent', true)}>Transparent</button>
              </div>
              <p className="settings-hint">Transparent exports only the blocks: no background, grid lines, time labels, or track headers.</p>
            </div>
            <div className="settings-row">
              <label className="settings-label">Block text</label>
              <div className="toggle-group">
                <button className={`toggle-btn ${!settings.exportShowText ? 'toggle-btn--active' : ''}`} onClick={() => set('exportShowText', false)}>Hide</button>
                <button className={`toggle-btn ${settings.exportShowText  ? 'toggle-btn--active' : ''}`} onClick={() => set('exportShowText', true)}>Show</button>
              </div>
              <p className="settings-hint">Block names, plus the time range on blocks that are an hour or longer.</p>
            </div>
            {!settings.exportTransparent && (
              <div className="settings-row">
                <label className="settings-label">Time labels</label>
                <div className="toggle-group">
                  <button className={`toggle-btn ${!settings.exportHideTimes ? 'toggle-btn--active' : ''}`} onClick={() => set('exportHideTimes', false)}>Show</button>
                  <button className={`toggle-btn ${settings.exportHideTimes  ? 'toggle-btn--active' : ''}`} onClick={() => set('exportHideTimes', true)}>Hide</button>
                </div>
              </div>
            )}
          </div>

          {!choice ? (
            <>
              <p className="settings-hint export-question">
                Which schedule do you want to export? Block text is hidden by default; change it below.
              </p>
              <div className="export-choices">
                {CHOICES.map(c => (
                  <button key={c.id} className="toggle-btn export-choice" onClick={() => setChoice(c.id)}>
                    {c.label}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className={`export-preview${settings.exportTransparent ? ' export-preview--transparent' : ''}`}>
                <canvas ref={canvasRef} className="export-canvas" />
              </div>
              <div className="export-actions">
                <button className="toggle-btn" onClick={() => setChoice(null)}>← Back</button>
                <button className="toggle-btn toggle-btn--active" onClick={handleDownload}>Download PNG</button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
