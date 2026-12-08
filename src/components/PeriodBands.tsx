import { useEffect, useRef, useState } from 'react'
import { formatColor, inkFor, parseColor } from '../theme/color'
import { PERIODS } from '../time/periods'
import { maToYear, type TimeScale } from '../time/time'

/** Room a label needs besides its text (px): the band's padding. */
const PADDING = 6

interface Room {
  /** The bands' width (px). */
  width: number
  /** Each period's labels, longest first, measured in the bands' font (px). */
  labels: { text: string; width: number }[][]
}

/**
 * The geologic periods under the deep-time slider, in the colours of the ICS
 * chart. Each is named in full where that fits, else shortened or by its map
 * symbol, and left unnamed where even that won't fit (the Quaternary is a
 * sliver).
 * The slider's value text names the period for screen readers, so the bands
 * are hidden from them.
 */
export function PeriodBands({ scale }: { scale: TimeScale }) {
  const ref = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState<Room | null>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const context = document.createElement('canvas').getContext('2d')
    if (!context) throw new Error('No 2D canvas to measure the period names')
    context.font = getComputedStyle(el).font
    const measure = (text: string) => context.measureText(text).width
    const labels = PERIODS.map((p) =>
      [p.name, p.short, p.symbol].map((text) => ({ text, width: measure(text) })),
    )
    const ro = new ResizeObserver(([entry]) => setRoom({ width: entry.contentRect.width, labels }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  /** The longest label that fits a band this wide (px), if any does. */
  function label(i: number, width: number) {
    return room?.labels[i].find((l) => l.width + PADDING <= width)?.text
  }

  return (
    <div ref={ref} className="period-bands small" aria-hidden="true">
      {PERIODS.map((p, i) => {
        const from = scale.toPosition(maToYear(p.start))
        const to = scale.toPosition(maToYear(p.end))
        if (to <= from) return null
        const color = parseColor(p.color)
        if (!color) throw new Error(`Not a colour: ${p.color}`)
        return (
          <span
            key={p.name}
            className="period-band"
            style={{
              left: `${from * 100}%`,
              width: `${(to - from) * 100}%`,
              background: p.color,
              color: formatColor(inkFor(color)),
            }}
          >
            {room && label(i, (to - from) * room.width)}
          </span>
        )
      })}
    </div>
  )
}
