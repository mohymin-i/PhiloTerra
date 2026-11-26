import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Body } from 'astronomy-engine'
import { useAppStore } from '../../state/store'
import { dateToYear } from '../../time/time'
import {
  PLANETS,
  astroTimeForYear,
  bodyHorizontal,
  compass,
  formatSolarDate,
  formatSolarTime,
  localMidnight,
  moonInfo,
  solarDayFraction,
  tonight,
} from '../../sky/astro'
import { loadCatalog, starColor, starVector, type Catalog } from '../../sky/catalog'
import { bortleAt, nightLimit } from '../../sky/skyglow'
import { useQuery } from '../../lib/useQuery'
import {
  eqjToHor,
  horizontal,
  limitingMagnitude,
  project,
  skyColor,
  unproject,
  type DomeView,
} from '../../sky/project'

const J2000_MS = Date.UTC(2000, 0, 1, 12)

interface Hit {
  x: number
  y: number
  label: string
  detail: string
}

function yearFromUt(ut: number): number {
  return dateToYear(new Date(J2000_MS + ut * 86_400_000))
}

/** Full-screen planetarium for the selected place and moment. */
export function SkyView({ onClose }: { onClose: () => void }) {
  const place = useAppStore((s) => s.place)!
  const year = useAppStore((s) => s.year)
  const setYear = useAppStore((s) => s.setYear)
  const clock = useAppStore((s) => s.clock)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const hits = useRef<Hit[]>([])
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [failed, setFailed] = useState(false)
  const [size, setSize] = useState({ w: 600, h: 600 })
  const [rotation, setRotation] = useState(180) // face south by default (northern hemisphere)
  const [zoom, setZoom] = useState(1)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [lines, setLines] = useState(true)
  const [labels, setLabels] = useState(true)
  const [picked, setPicked] = useState<Hit | null>(null)
  const drag = useRef<{ angle: number; rotation: number; moved: boolean } | null>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ dist: number; zoom: number } | null>(null)

  const t = astroTimeForYear(year)
  const bortle = useQuery(`bortle:${place.lat.toFixed(2)},${place.lon.toFixed(2)}`, () =>
    bortleAt(place.lat, place.lon),
  ).data

  useEffect(() => {
    loadCatalog().then(setCatalog, () => setFailed(true))
  }, [])

  // Southern-hemisphere observers face north by default.
  useEffect(() => {
    setRotation(place.lat >= 0 ? 180 : 0)
  }, [place.lat])

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const ro = new ResizeObserver(([e]) =>
      setSize({ w: e.contentRect.width, h: e.contentRect.height }),
    )
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const view: DomeView = {
    cx: size.w / 2 + offset.x,
    cy: size.h / 2 + offset.y,
    radius: Math.min(size.w, size.h) / 2 - 28,
    zoom,
    rotation,
  }

  // Draw.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !t) return
    const dpr = window.devicePixelRatio || 1
    canvas.width = size.w * dpr
    canvas.height = size.h * dpr
    const ctx = canvas.getContext('2d')!
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const p = { lat: place.lat, lon: place.lon }
    const sun = bodyHorizontal(Body.Sun, p, t)
    // Twilight or light pollution, whichever hides more stars.
    const limit = Math.min(limitingMagnitude(sun.altitude), nightLimit(bortle ?? 1, year))
    const R = view.radius * view.zoom
    const found: Hit[] = []
    const queued: Label[] = []

    ctx.fillStyle = '#020309'
    ctx.fillRect(0, 0, size.w, size.h)
    ctx.save()
    ctx.beginPath()
    ctx.arc(view.cx, view.cy, R, 0, Math.PI * 2)
    ctx.fillStyle = skyColor(sun.altitude)
    ctx.fill()
    ctx.clip()

    if (catalog) {
      const rot = eqjToHor(p, t)
      const years = year - 2000
      const pos = catalog.stars.map((s) => horizontal(rot, starVector(s, years)))

      if (lines) {
        ctx.strokeStyle = 'rgba(140,170,255,0.28)'
        ctx.lineWidth = 1
        for (const c of catalog.constellations) {
          for (const line of c.lines) {
            ctx.beginPath()
            line.forEach((i, k) => {
              const h = pos[i]
              const q = project(view, h.alt, h.az)
              if (k === 0 || pos[line[k - 1]].alt < -10 || h.alt < -10) ctx.moveTo(q.x, q.y)
              else ctx.lineTo(q.x, q.y)
            })
            ctx.stroke()
          }
          if (labels) {
            // Label at the mean position of the figure's stars, if above the horizon.
            const idx = [...new Set(c.lines.flat())]
            const v = idx.reduce(
              (a, i) => {
                const s = starVector(catalog.stars[i], years)
                return [a[0] + s[0], a[1] + s[1], a[2] + s[2]]
              },
              [0, 0, 0],
            )
            const n = Math.hypot(v[0], v[1], v[2])
            const h = horizontal(rot, [v[0] / n, v[1] / n, v[2] / n])
            if (h.alt > 3) {
              const q = project(view, h.alt, h.az)
              queued.push({
                text: c.name.toUpperCase(),
                x: q.x,
                y: q.y,
                align: 'center',
                font: '11px system-ui, sans-serif',
                color: 'rgba(160,185,255,0.55)',
                priority: 0,
              })
            }
          }
        }
      }

      catalog.stars.forEach((s, i) => {
        const h = pos[i]
        if (h.alt < 0 || s.mag > limit) return
        const q = project(view, h.alt, h.az)
        if (q.x < -10 || q.y < -10 || q.x > size.w + 10 || q.y > size.h + 10) return
        // Fainter near the horizon (atmospheric extinction) and as the limit nears.
        const fade = Math.min(1, h.alt / 8 + 0.25) * Math.min(1, (limit - s.mag) / 1.5 + 0.2)
        const r = Math.max(0.5, (6.8 - s.mag) * 0.45) * Math.sqrt(view.zoom)
        ctx.globalAlpha = Math.max(0.15, fade)
        ctx.fillStyle = starColor(s.ci)
        ctx.beginPath()
        ctx.arc(q.x, q.y, r, 0, Math.PI * 2)
        ctx.fill()
        ctx.globalAlpha = 1
        if (s.name && s.mag < 4.5) {
          found.push({
            x: q.x,
            y: q.y,
            label: s.name,
            detail: `star, magnitude ${s.mag.toFixed(1)}`,
          })
          if (labels && s.mag < 1.6) {
            queued.push({
              text: s.name,
              x: q.x + r + 3,
              y: q.y + 3,
              align: 'left',
              font: '11px system-ui, sans-serif',
              color: 'rgba(230,235,255,0.8)',
              priority: 1,
            })
          }
        }
      })
    }

    // Planets, Moon, Sun.
    for (const body of PLANETS) {
      const h = bodyHorizontal(body, p, t)
      if (h.altitude < 0) continue
      const q = project(view, h.altitude, h.azimuth)
      ctx.fillStyle = '#ffe9a8'
      ctx.beginPath()
      ctx.arc(q.x, q.y, 3.5 * Math.sqrt(view.zoom), 0, Math.PI * 2)
      ctx.fill()
      queued.push({
        text: body,
        x: q.x + 7,
        y: q.y + 4,
        align: 'left',
        font: '600 12px system-ui, sans-serif',
        color: '#ffe9a8',
        priority: 2,
      })
      found.push({ x: q.x, y: q.y, label: body, detail: 'planet' })
    }
    const moon = bodyHorizontal(Body.Moon, p, t)
    if (moon.altitude > -1) {
      const q = project(view, moon.altitude, moon.azimuth)
      const m = moonInfo(p, t)
      // The lit limb faces the Sun, wherever it is (below the horizon too).
      const sq = project(view, sun.altitude, sun.azimuth)
      drawMoon(
        ctx,
        q.x,
        q.y,
        9 * Math.sqrt(view.zoom),
        m.illuminated,
        Math.atan2(sq.y - q.y, sq.x - q.x),
      )
      found.push({
        x: q.x,
        y: q.y,
        label: 'Moon',
        detail: `${m.phaseName}, ${Math.round(m.illuminated * 100)}% lit`,
      })
    }
    if (sun.altitude > -1) {
      const q = project(view, sun.altitude, sun.azimuth)
      ctx.fillStyle = '#fff6c8'
      ctx.shadowColor = '#fff2a0'
      ctx.shadowBlur = 24
      ctx.beginPath()
      ctx.arc(q.x, q.y, 10 * Math.sqrt(view.zoom), 0, Math.PI * 2)
      ctx.fill()
      ctx.shadowBlur = 0
      found.push({ x: q.x, y: q.y, label: 'Sun', detail: 'never look at it directly' })
    }
    placeLabels(ctx, queued)
    ctx.restore()

    // Horizon ring and compass points.
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.arc(view.cx, view.cy, R, 0, Math.PI * 2)
    ctx.stroke()
    ctx.font = '600 13px system-ui, sans-serif'
    ctx.textAlign = 'center'
    for (const [az, name] of [
      [0, 'N'],
      [90, 'E'],
      [180, 'S'],
      [270, 'W'],
    ] as const) {
      const q = project({ ...view, zoom: 1 }, 0, az)
      const dx = q.x - view.cx
      const dy = q.y - view.cy
      const k = (R + 14) / Math.max(1, Math.hypot(dx, dy))
      ctx.fillStyle = name === 'N' ? '#f5b642' : '#cfd6e6'
      ctx.fillText(name, view.cx + dx * k, view.cy + dy * k + 4)
    }
    hits.current = found
    // `view` is derived from the listed state.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog, bortle, place.lat, place.lon, year, size, rotation, zoom, offset, lines, labels])

  function screenAngle(x: number, y: number) {
    return (Math.atan2(x - view.cx, view.cy - y) * 180) / Math.PI
  }

  function local(e: PointerEvent) {
    const r = canvasRef.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  function onPointerDown(e: PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId)
    const q = local(e)
    pointers.current.set(e.pointerId, q)
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom }
      drag.current = null
    } else {
      drag.current = { angle: screenAngle(q.x, q.y), rotation, moved: false }
    }
  }

  function onPointerMove(e: PointerEvent<HTMLCanvasElement>) {
    if (!pointers.current.has(e.pointerId)) return
    const q = local(e)
    pointers.current.set(e.pointerId, q)
    if (pinch.current && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      const d = Math.hypot(a.x - b.x, a.y - b.y)
      setZoom(Math.min(5, Math.max(1, (pinch.current.zoom * d) / pinch.current.dist)))
    } else if (drag.current) {
      const delta = screenAngle(q.x, q.y) - drag.current.angle
      if (Math.abs(delta) > 0.5) drag.current.moved = true
      setRotation((drag.current.rotation + delta + 360) % 360)
    }
  }

  function onPointerUp(e: PointerEvent<HTMLCanvasElement>) {
    const q = local(e)
    const wasTap = drag.current && !drag.current.moved
    pointers.current.delete(e.pointerId)
    if (pointers.current.size < 2) pinch.current = null
    drag.current = null
    if (!wasTap) return
    let best: Hit | null = null
    let bestD = 18
    for (const h of hits.current) {
      const d = Math.hypot(h.x - q.x, h.y - q.y)
      if (d < bestD) {
        best = h
        bestD = d
      }
    }
    if (best) {
      const hor = unproject(view, best.x, best.y)
      setPicked({
        ...best,
        detail: `${best.detail} · ${compass(hor.az)}, ${Math.round(hor.alt)}° up`,
      })
    } else setPicked(null)
  }

  function onWheel(e: React.WheelEvent) {
    const q = { x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY }
    const next = Math.min(5, Math.max(1, zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15)))
    // Zoom about the pointer: keep the point under it fixed.
    const k = next / zoom
    const cx = q.x + (view.cx - q.x) * k
    const cy = q.y + (view.cy - q.y) * k
    setZoom(next)
    setOffset(next === 1 ? { x: 0, y: 0 } : { x: cx - size.w / 2, y: cy - size.h / 2 })
  }

  function setSolarTime(fraction: number) {
    if (!t) return
    const midnight = localMidnight(t, place.lon)
    setYear(yearFromUt(midnight.ut + fraction))
  }

  function shiftDays(days: number) {
    if (t) setYear(yearFromUt(t.ut + days))
  }

  return (
    <div className="sky-view" role="dialog" aria-modal="true" aria-label="Planetarium">
      <div className="sky-canvas" ref={wrapRef}>
        <canvas
          ref={canvasRef}
          style={{ width: size.w, height: size.h }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onWheel={onWheel}
          aria-label="Sky dome. Drag to turn, pinch or scroll to zoom, tap an object to identify it."
        />
        {failed && <p className="sky-message">Couldn't load the star catalog.</p>}
        {picked && (
          <div className="sky-picked panel">
            <strong>{picked.label}</strong>
            <div className="muted small">{picked.detail}</div>
          </div>
        )}
      </div>
      <div className="sky-controls panel">
        <div className="time-row">
          <strong>{place.name ?? 'Selected place'}</strong>
          <span className="time-label">
            {t && `${formatSolarDate(t, place.lon)} · ${formatSolarTime(t, place.lon, clock)}`}
          </span>
          <button onClick={onClose} aria-label="Close planetarium" className="sky-close">
            Close
          </button>
        </div>
        {t && (
          <input
            type="range"
            className="time-range"
            min={0}
            max={1439}
            value={Math.round(solarDayFraction(t, place.lon) * 1440) % 1440}
            onChange={(e) => setSolarTime(Number(e.target.value) / 1440)}
            aria-label="Local solar time"
            aria-valuetext={formatSolarTime(t, place.lon, clock)}
          />
        )}
        <div className="time-row">
          <button onClick={() => shiftDays(-1)}>−1 day</button>
          <button onClick={() => shiftDays(1)}>+1 day</button>
          <button onClick={() => t && setYear(yearFromUt(tonight(place, t).ut))}>Tonight</button>
          <button aria-pressed={lines} onClick={() => setLines(!lines)}>
            Constellations
          </button>
          <button aria-pressed={labels} onClick={() => setLabels(!labels)}>
            Labels
          </button>
          {(zoom !== 1 || offset.x !== 0) && (
            <button
              onClick={() => {
                setZoom(1)
                setOffset({ x: 0, y: 0 })
              }}
            >
              Reset view
            </button>
          )}
        </div>
        <p className="muted small">
          Stars: HYG database (CC BY-SA 4.0). Constellation figures: d3-celestial. Positions include
          precession and proper motion; far from today they are approximate. Dates are Gregorian,
          extended back before 1582.
        </p>
      </div>
    </div>
  )
}

interface Label {
  text: string
  x: number
  y: number
  align: CanvasTextAlign
  font: string
  color: string
  /** 2 planets, 1 bright stars, 0 constellation names. */
  priority: number
}

/**
 * Draws labels without overlaps: important ones first, nudged up or down when
 * they collide; constellation names that would collide are skipped.
 */
function placeLabels(ctx: CanvasRenderingContext2D, labels: Label[]) {
  const placed: { x0: number; y0: number; x1: number; y1: number }[] = []
  const overlaps = (b: (typeof placed)[number]) =>
    placed.some((p) => b.x0 < p.x1 && b.x1 > p.x0 && b.y0 < p.y1 && b.y1 > p.y0)
  for (const l of [...labels].sort((a, b) => b.priority - a.priority)) {
    ctx.font = l.font
    const w = ctx.measureText(l.text).width
    const x0 = l.align === 'center' ? l.x - w / 2 : l.x
    const nudges = l.priority > 0 ? [0, 13, -13, 26, -26] : [0]
    for (const dy of nudges) {
      const box = { x0: x0 - 2, y0: l.y + dy - 11, x1: x0 + w + 2, y1: l.y + dy + 3 }
      if (overlaps(box)) continue
      placed.push(box)
      ctx.fillStyle = l.color
      ctx.textAlign = l.align
      ctx.fillText(l.text, l.x, l.y + dy)
      break
    }
  }
}

/**
 * Moon disk with its phase. `illuminated` is the lit fraction (0–1) and
 * `towardSun` the screen angle (radians) from the Moon to the Sun, so the lit
 * limb faces the Sun in either hemisphere.
 */
function drawMoon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  illuminated: number,
  towardSun: number,
) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(towardSun)
  ctx.fillStyle = '#2a2f3a'
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, Math.PI * 2)
  ctx.fill()
  // In this frame the Sun is along +x: the lit half is the right semicircle,
  // closed by a terminator ellipse whose half-width is |1 − 2·lit| · r.
  const k = 1 - 2 * illuminated // 1 new … −1 full
  ctx.fillStyle = '#f1efe6'
  ctx.beginPath()
  ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false)
  ctx.ellipse(0, 0, Math.abs(k) * r, r, 0, Math.PI / 2, -Math.PI / 2, k > 0)
  ctx.fill()
  ctx.restore()
}
