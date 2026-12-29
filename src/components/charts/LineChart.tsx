import { useState, type PointerEvent } from 'react'
import { clamp } from '../../lib/math'
import { axisMargin, linear, niceDomain, niceTicks, tickDecimals } from './scale'
import { useWidth } from './useWidth'

export interface Series {
  name: string
  /** CSS color, normally a var(--series-n) token. */
  color: string
  values: (number | null)[]
}

interface Props {
  /** Shared x values for all series (e.g. months or years). */
  x: number[]
  series: Series[]
  formatX: (x: number) => string
  /** A value with its unit; `decimals` is given for the axis, whose labels must be exact. */
  formatY: (y: number, decimals?: number) => string
  /** Accessible summary of what the chart shows. */
  label: string
  height?: number
  /** Optional x to mark (e.g. the slider's year). */
  markX?: number
  /** Optional horizontal reference line, e.g. a baseline. */
  referenceY?: { value: number; label: string }
  /** Tick values to label on the x axis (default: about five evenly spaced). */
  xTicks?: number[]
}

const M = { top: 12, right: 12, bottom: 22 }

/** Line chart with a crosshair tooltip (mouse, touch and keyboard). */
export function LineChart({
  x,
  series,
  formatX,
  formatY,
  label,
  height = 150,
  markX,
  referenceY,
  xTicks,
}: Props) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)

  const all = series.flatMap((s) => s.values).filter((v): v is number => v != null)
  const [y0, y1] = niceDomain(referenceY ? [...all, referenceY.value] : all)
  const ticksY = niceTicks(y0, y1, 4)
  const decimals = tickDecimals(ticksY)
  const left = axisMargin(ticksY.map((t) => formatY(t, decimals)))
  const sx = linear(x[0], x[x.length - 1], left, width - M.right)
  const sy = linear(y0, y1, height - M.bottom, M.top)
  const ticksX = xTicks ?? niceTicks(x[0], x[x.length - 1], 5).filter((t) => t >= x[0])

  function path(values: (number | null)[]): string {
    let d = ''
    values.forEach((v, i) => {
      if (v == null) return
      d += `${d && values[i - 1] != null ? 'L' : 'M'}${sx(x[i]).toFixed(1)},${sy(v).toFixed(1)}`
    })
    return d
  }

  function onPointer(e: PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    const px = e.clientX - rect.left
    let best = 0
    for (let i = 1; i < x.length; i++)
      if (Math.abs(sx(x[i]) - px) < Math.abs(sx(x[best]) - px)) best = i
    setHover(best)
  }

  const last = x.length - 1
  return (
    <div className="chart" ref={ref}>
      {series.length > 1 && (
        <ul className="chart-legend">
          {series.map((s) => (
            <li key={s.name}>
              <span className="line-key" style={{ background: s.color }} />
              {s.name}
            </li>
          ))}
        </ul>
      )}
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={label}
        tabIndex={0}
        onPointerMove={onPointer}
        onPointerDown={onPointer}
        onPointerLeave={() => setHover(null)}
        onBlur={() => setHover(null)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') setHover((h) => Math.min(last, (h ?? -1) + 1))
          if (e.key === 'ArrowLeft') setHover((h) => Math.max(0, (h ?? last + 1) - 1))
        }}
      >
        {ticksY.map((t) => (
          <g key={t}>
            <line className="grid" x1={left} x2={width - M.right} y1={sy(t)} y2={sy(t)} />
            <text className="axis" x={left - 6} y={sy(t)} dy="0.32em" textAnchor="end">
              {formatY(t, decimals)}
            </text>
          </g>
        ))}
        {ticksX.map((t) => (
          <text key={t} className="axis" x={sx(t)} y={height - 6} textAnchor="middle">
            {formatX(t)}
          </text>
        ))}
        {referenceY && (
          <g>
            <line
              className="reference"
              x1={left}
              x2={width - M.right}
              y1={sy(referenceY.value)}
              y2={sy(referenceY.value)}
            />
            <text className="axis" x={left + 4} y={sy(referenceY.value) - 4} textAnchor="start">
              {referenceY.label}
            </text>
          </g>
        )}
        {markX !== undefined && markX >= x[0] && markX <= x[last] && (
          <line
            className="mark-x"
            x1={sx(markX)}
            x2={sx(markX)}
            y1={M.top}
            y2={height - M.bottom}
          />
        )}
        {series.map((s) => (
          <path key={s.name} d={path(s.values)} fill="none" stroke={s.color} strokeWidth={2} />
        ))}
        {/* Direct labels at the right end, for up to four series. */}
        {series.length > 1 &&
          series.length <= 4 &&
          series.map((s) => {
            const v = s.values[last]
            return v == null ? null : (
              <text
                key={s.name}
                className="direct-label"
                x={sx(x[last]) - 2}
                y={sy(v) - 6}
                textAnchor="end"
              >
                {s.name}
              </text>
            )
          })}
        {hover !== null && (
          <g>
            <line
              className="crosshair"
              x1={sx(x[hover])}
              x2={sx(x[hover])}
              y1={M.top}
              y2={height - M.bottom}
            />
            {series.map((s) =>
              s.values[hover] == null ? null : (
                <rect
                  key={s.name}
                  x={sx(x[hover]) - 4}
                  y={sy(s.values[hover]!) - 4}
                  width={8}
                  height={8}
                  fill={s.color}
                  className="hover-dot"
                />
              ),
            )}
          </g>
        )}
      </svg>
      {hover !== null && (
        <div
          className="chart-tooltip"
          style={{
            left: clamp(sx(x[hover]) + 10, 0, width - 130),
            top: series.length > 1 ? 26 : 4,
          }}
        >
          <div className="muted small">{formatX(x[hover])}</div>
          {series.map((s) =>
            s.values[hover] == null ? null : (
              <div key={s.name}>
                <span className="line-key" style={{ background: s.color }} />
                <strong>{formatY(s.values[hover]!)}</strong> <span className="muted">{s.name}</span>
              </div>
            ),
          )}
        </div>
      )}
    </div>
  )
}
