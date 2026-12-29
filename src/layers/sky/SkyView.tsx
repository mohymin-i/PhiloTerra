import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { AstroTime, Body } from 'astronomy-engine'
import { useAppStore } from '../../state/store'
import { compass, type LatLon } from '../../lib/geo'
import { clamp, mod } from '../../lib/math'
import { useQuery } from '../../lib/useQuery'
import {
  PLANETS,
  astroTimeForYear,
  bodyHorizontal,
  formatSolarDate,
  formatSolarTime,
  localMidnight,
  moonPhase,
  solarDayFraction,
  tonight,
  yearOfAstroTime,
} from '../../sky/astro'
import {
  FAINTEST_STAR,
  loadCatalog,
  starColor,
  starVector,
  type Catalog,
  type Star,
} from '../../sky/catalog'
import { nightLimit } from '../../sky/skyglow'
import {
  eqjToHor,
  horizontal,
  limitingMagnitude,
  project,
  screenDirection,
  skyColor,
  unproject,
  type DomeView,
} from '../../sky/project'
import { useBortle } from './useBortle'

/** Something drawn on the dome that a tap can identify. */
interface Hit {
  x: number
  y: number
  label: string
  detail: string
}

const MAX_ZOOM = 5

/** Full-screen planetarium for the selected place and moment. */
export function SkyView({ onClose }: { onClose: () => void }) {
  const place = useAppStore((s) => s.place)!
  const year = useAppStore((s) => s.year)
  const setYear = useAppStore((s) => s.setYear)
  const clock = useAppStore((s) => s.clock)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const hits = useRef<Hit[]>([])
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
  const catalog = useQuery('sky-catalog', loadCatalog)
  const bortle = useBortle(place)
  const failed = [catalog, bortle].filter((q) => q.error)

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

  // Where everything is in the sky depends on the moment and the place, not on
  // how the dome is turned or zoomed: work it out once, not on every frame of a drag.
  const sky = useMemo(() => {
    const at = astroTimeForYear(year)
    return at ? skyAt({ lat: place.lat, lon: place.lon }, at, year, catalog.data) : null
  }, [place.lat, place.lon, year, catalog.data])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !sky) return
    const dpr = window.devicePixelRatio || 1
    canvas.width = size.w * dpr
    canvas.height = size.h * dpr
    const ctx = canvas.getContext('2d')!
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const scene: Scene = { ctx, view, width: size.w, height: size.h, hits: [], labels: [] }

    ctx.save()
    drawDome(scene, sky.sun.altitude)
    // Stars wait for the light-pollution estimate rather than assume a pristine sky.
    if (catalog.data && sky.stars && bortle.data !== undefined) {
      // Twilight or light pollution, whichever hides more stars.
      const limit = Math.min(limitingMagnitude(sky.sun.altitude), nightLimit(bortle.data, year))
      if (lines) drawConstellations(scene, catalog.data, sky.stars, sky.constellationNames, labels)
      drawStars(scene, catalog.data.stars, sky.stars, limit, labels)
    }
    drawSolarSystem(scene, sky)
    placeLabels(ctx, scene.labels)
    ctx.restore()
    drawHorizon(scene)
    hits.current = scene.hits
    // `view` is derived from the listed state.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [sky, catalog.data, bortle.data, year, size, rotation, zoom, offset, lines, labels])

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
      setZoom(clamp((pinch.current.zoom * d) / pinch.current.dist, 1, MAX_ZOOM))
    } else if (drag.current) {
      const delta = screenAngle(q.x, q.y) - drag.current.angle
      if (Math.abs(delta) > 0.5) drag.current.moved = true
      setRotation(mod(drag.current.rotation + delta, 360))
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
    const next = clamp(zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15), 1, MAX_ZOOM)
    // Zoom about the pointer: keep the point under it fixed.
    const k = next / zoom
    const cx = q.x + (view.cx - q.x) * k
    const cy = q.y + (view.cy - q.y) * k
    setZoom(next)
    setOffset(next === 1 ? { x: 0, y: 0 } : { x: cx - size.w / 2, y: cy - size.h / 2 })
  }

  /** Moves the slider to an astronomy-engine time (UT days since J2000). */
  const goToUt = (ut: number) => setYear(yearOfAstroTime(new AstroTime(ut)))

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
        {failed.length > 0 && (
          <p className="sky-message" role="alert">
            Couldn't load the {catalog.error ? 'star catalog' : 'light-pollution estimate'}.{' '}
            <button className="link-button" onClick={() => failed.forEach((q) => q.retry?.())}>
              Try again
            </button>
          </p>
        )}
        {picked && (
          <div className="sky-picked panel">
            <strong>{picked.label}</strong>
            <div className="muted small">{picked.detail}</div>
          </div>
        )}
      </div>
      <div className="sky-controls panel">
        <div className="time-row">
          <strong>{place.name ?? 'Selected point'}</strong>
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
            value={minuteOfDay(t, place.lon)}
            // How far the gold fill reaches along the track (index.css).
            style={{ '--p': minuteOfDay(t, place.lon) / 1439 } as CSSProperties}
            onChange={(e) => goToUt(localMidnight(t, place.lon).ut + Number(e.target.value) / 1440)}
            aria-label="Local solar time"
            aria-valuetext={formatSolarTime(t, place.lon, clock)}
          />
        )}
        <div className="time-row">
          <button onClick={() => t && goToUt(t.ut - 1)}>−1 day</button>
          <button onClick={() => t && goToUt(t.ut + 1)}>+1 day</button>
          <button onClick={() => t && goToUt(tonight(place, t).ut)}>Tonight</button>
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
          Stars: HYG database (CC BY-SA 4.0), down to magnitude {FAINTEST_STAR}; under the darkest
          skies (Bortle 1 to 3) keen eyes see a little fainter. Constellation figures: d3-celestial.
          Positions include precession and proper motion; far from today they are approximate. Dates
          are Gregorian, extended back before 1582.
        </p>
      </div>
    </div>
  )
}

/** One frame being drawn: the canvas, the dome, and what the frame collects. */
interface Scene {
  ctx: CanvasRenderingContext2D
  view: DomeView
  width: number
  height: number
  /** Tap targets found while drawing. */
  hits: Hit[]
  /** Labels, placed together at the end so they don't overlap. */
  labels: Label[]
}

type Horizontal = { alt: number; az: number }

/** A body's place in the sky, in astronomy-engine's terms (degrees). */
type BodyPosition = { altitude: number; azimuth: number }

/** Everything's position in the sky for one place and moment. */
interface SkyPositions {
  sun: BodyPosition
  moon: BodyPosition & { phaseName: string; illuminated: number }
  planets: (BodyPosition & { name: string })[]
  /** Per catalog star (null until the catalog loads). */
  stars: Horizontal[] | null
  /** Where each constellation's name goes: the mean direction of its stars. */
  constellationNames: { name: string; at: Horizontal }[] | null
}

function skyAt(place: LatLon, t: AstroTime, year: number, catalog?: Catalog): SkyPositions {
  const position = (body: Body): BodyPosition => {
    const h = bodyHorizontal(body, place, t)
    return { altitude: h.altitude, azimuth: h.azimuth }
  }
  let stars: Horizontal[] | null = null
  let constellationNames: SkyPositions['constellationNames'] = null
  if (catalog) {
    const rot = eqjToHor(place, t)
    const years = year - 2000
    stars = catalog.stars.map((s) => horizontal(rot, starVector(s, years)))
    constellationNames = catalog.constellations.map((c) => {
      const members = [...new Set(c.lines.flat())].map((i) => starVector(catalog.stars[i], years))
      return { name: c.name, at: horizontal(rot, meanDirection(members)) }
    })
  }
  return {
    sun: position(Body.Sun),
    moon: { ...position(Body.Moon), ...moonPhase(t) },
    planets: PLANETS.map((body) => ({ name: body, ...position(body) })),
    stars,
    constellationNames,
  }
}

/** Dome radius on screen. */
const domeRadius = (view: DomeView) => view.radius * view.zoom

/** Night background, the sky disk coloured for the Sun's altitude, clipped to the dome. */
function drawDome({ ctx, view, width, height }: Scene, sunAltitude: number) {
  ctx.fillStyle = '#020309'
  ctx.fillRect(0, 0, width, height)
  ctx.beginPath()
  ctx.arc(view.cx, view.cy, domeRadius(view), 0, Math.PI * 2)
  ctx.fillStyle = skyColor(sunAltitude)
  ctx.fill()
  ctx.clip()
}

/** Constellation figures, and their names at the mean position of their stars. */
function drawConstellations(
  scene: Scene,
  catalog: Catalog,
  pos: Horizontal[],
  names: SkyPositions['constellationNames'],
  withLabels: boolean,
) {
  const { ctx, view } = scene
  ctx.strokeStyle = 'rgba(140,170,255,0.28)'
  ctx.lineWidth = 1
  for (const c of catalog.constellations) {
    for (const line of c.lines) {
      ctx.beginPath()
      line.forEach((i, k) => {
        const h = pos[i]
        const q = project(view, h.alt, h.az)
        // Lift the pen across stretches well below the horizon.
        if (k === 0 || pos[line[k - 1]].alt < -10 || h.alt < -10) ctx.moveTo(q.x, q.y)
        else ctx.lineTo(q.x, q.y)
      })
      ctx.stroke()
    }
  }
  if (!withLabels || !names) return
  for (const { name, at: h } of names) {
    if (h.alt <= 3) continue
    const q = project(view, h.alt, h.az)
    scene.labels.push({
      text: name.toUpperCase(),
      x: q.x,
      y: q.y,
      align: 'center',
      font: '11px system-ui, sans-serif',
      color: 'rgba(160,185,255,0.55)',
      priority: 0,
    })
  }
}

/** Unit vector of the average of some unit vectors. */
function meanDirection(vectors: [number, number, number][]): [number, number, number] {
  const sum = vectors.reduce((a, v) => [a[0] + v[0], a[1] + v[1], a[2] + v[2]], [0, 0, 0])
  const n = Math.hypot(sum[0], sum[1], sum[2])
  return [sum[0] / n, sum[1] / n, sum[2] / n]
}

/** Stars above the horizon down to the limiting magnitude; bright named ones are tappable. */
function drawStars(
  scene: Scene,
  stars: Star[],
  pos: Horizontal[],
  limit: number,
  withLabels: boolean,
) {
  const { ctx, view, width, height } = scene
  stars.forEach((s, i) => {
    const h = pos[i]
    if (h.alt < 0 || s.mag > limit) return
    const q = project(view, h.alt, h.az)
    if (q.x < -10 || q.y < -10 || q.x > width + 10 || q.y > height + 10) return
    // Fainter near the horizon (atmospheric extinction) and as the limit nears.
    const fade = Math.min(1, h.alt / 8 + 0.25) * Math.min(1, (limit - s.mag) / 1.5 + 0.2)
    const r = Math.max(0.5, (6.8 - s.mag) * 0.45) * Math.sqrt(view.zoom)
    ctx.globalAlpha = Math.max(0.15, fade)
    ctx.fillStyle = starColor(s.ci)
    ctx.beginPath()
    ctx.arc(q.x, q.y, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalAlpha = 1
    if (!s.name || s.mag >= 4.5) return
    scene.hits.push({
      x: q.x,
      y: q.y,
      label: s.name,
      detail: `star, magnitude ${s.mag.toFixed(1)}`,
    })
    if (withLabels && s.mag < 1.6) {
      scene.labels.push({
        text: s.name,
        x: q.x + r + 3,
        y: q.y + 3,
        align: 'left',
        font: '11px system-ui, sans-serif',
        color: 'rgba(230,235,255,0.8)',
        priority: 1,
      })
    }
  })
}

/** Planets, the Moon (with its phase) and the Sun, when up. */
function drawSolarSystem(scene: Scene, { sun, moon, planets }: SkyPositions) {
  const { ctx, view } = scene
  const scale = Math.sqrt(view.zoom)
  for (const h of planets) {
    const body = h.name
    if (h.altitude < 0) continue
    const q = project(view, h.altitude, h.azimuth)
    ctx.fillStyle = '#ffe9a8'
    ctx.beginPath()
    ctx.arc(q.x, q.y, 3.5 * scale, 0, Math.PI * 2)
    ctx.fill()
    scene.labels.push({
      text: body,
      x: q.x + 7,
      y: q.y + 4,
      align: 'left',
      font: '600 12px system-ui, sans-serif',
      color: '#ffe9a8',
      priority: 2,
    })
    scene.hits.push({ x: q.x, y: q.y, label: body, detail: 'planet' })
  }
  if (moon.altitude > -1) {
    const q = project(view, moon.altitude, moon.azimuth)
    // The lit limb faces the Sun, wherever it is (below the horizon too).
    const towardSun = screenDirection(
      view,
      { alt: moon.altitude, az: moon.azimuth },
      { alt: sun.altitude, az: sun.azimuth },
    )
    drawMoon(ctx, q.x, q.y, 9 * scale, moon.illuminated, towardSun)
    scene.hits.push({
      x: q.x,
      y: q.y,
      label: 'Moon',
      detail: `${moon.phaseName}, ${Math.round(moon.illuminated * 100)}% lit`,
    })
  }
  if (sun.altitude > -1) {
    const q = project(view, sun.altitude, sun.azimuth)
    ctx.fillStyle = '#fff6c8'
    ctx.shadowColor = '#fff2a0'
    ctx.shadowBlur = 24
    ctx.beginPath()
    ctx.arc(q.x, q.y, 10 * scale, 0, Math.PI * 2)
    ctx.fill()
    ctx.shadowBlur = 0
    scene.hits.push({ x: q.x, y: q.y, label: 'Sun', detail: 'never look at it directly' })
  }
}

/** Horizon ring and compass points, outside the dome's clip. */
function drawHorizon({ ctx, view }: Scene) {
  const R = domeRadius(view)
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
 * `towardSun` the screen angle (radians) in which the Sun lies, so the lit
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

/** Minutes after local solar midnight (0–1439), for the time-of-day slider. */
function minuteOfDay(t: AstroTime, lon: number): number {
  return Math.round(solarDayFraction(t, lon) * 1440) % 1440
}
