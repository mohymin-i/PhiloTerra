import { useState } from 'react'
import { axisMargin, linear, niceDomain, niceTicks, tickDecimals } from './scale'
import { useWidth } from './useWidth'

interface Props {
  labels: string[]
  values: number[]
  color: string
  /** A value with its unit; `decimals` is given for the axis, whose labels must be exact. */
  formatY: (y: number, decimals?: number) => string
  label: string
  height?: number
}

const M = { top: 10, right: 8, bottom: 22 }

/** Single-series bar chart with per-bar hover/tap tooltips. */
export function BarChart({ labels, values, color, formatY, label, height = 120 }: Props) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const [, y1] = niceDomain(values, true)
  const sy = linear(0, y1, height - M.bottom, M.top)
  const ticks = niceTicks(0, y1, 3)
  const decimals = tickDecimals(ticks)
  const left = axisMargin(ticks.map((t) => formatY(t, decimals)))
  const band = (width - left - M.right) / values.length
  const barW = Math.max(2, band - 2) // 2px surface gap between bars

  return (
    <div className="chart" ref={ref}>
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={label}
        onPointerLeave={() => setHover(null)}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line className="grid" x1={left} x2={width - M.right} y1={sy(t)} y2={sy(t)} />
            <text className="axis" x={left - 6} y={sy(t)} dy="0.32em" textAnchor="end">
              {formatY(t, decimals)}
            </text>
          </g>
        ))}
        {values.map((v, i) => {
          const x = left + i * band + 1
          const top = sy(v)
          const h = Math.max(0, sy(0) - top)
          const r = Math.min(4, barW / 2, h)
          // Rounded data end at the top, square at the baseline.
          const d = `M${x},${sy(0)}V${top + r}Q${x},${top} ${x + r},${top}H${x + barW - r}Q${x + barW},${top} ${x + barW},${top + r}V${sy(0)}Z`
          return (
            <g key={i}>
              <path d={d} fill={color} opacity={hover === null || hover === i ? 1 : 0.55} />
              {/* Hit target taller and wider than the bar itself. */}
              <rect
                x={left + i * band}
                y={M.top}
                width={band}
                height={height - M.top - M.bottom}
                fill="transparent"
                onPointerEnter={() => setHover(i)}
                onPointerDown={() => setHover(i)}
              />
              <text className="axis" x={x + barW / 2} y={height - 6} textAnchor="middle">
                {labels[i]}
              </text>
            </g>
          )
        })}
      </svg>
      {hover !== null && (
        <div
          className="chart-tooltip"
          style={{ left: Math.min(width - 110, left + hover * band + band), top: 4 }}
        >
          <div className="muted small">{labels[hover]}</div>
          <strong>{formatY(values[hover])}</strong>
        </div>
      )}
    </div>
  )
}
