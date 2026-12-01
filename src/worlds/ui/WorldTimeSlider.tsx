/** "When" on an invented world: 500 million years ago to now, with Play. */
import type { CSSProperties } from 'react'
import { formatWorldTime } from '../history'

export function WorldTimeSlider({
  frame,
  ready,
  total,
  frameMyr,
  playing,
  failed,
  onChange,
  onPlay,
  onPause,
  onRetry,
}: {
  frame: number
  /** Frames worked out so far; the slider stops at the last of them. */
  ready: number
  total: number
  frameMyr: number
  playing: boolean
  /** Why the history stopped short, if it did. */
  failed?: string
  onRetry?: () => void
  onChange: (frame: number) => void
  onPlay: () => void
  onPause: () => void
}) {
  const ma = (total - 1 - frame) * frameMyr
  const done = ready >= total
  return (
    <div className="world-time panel">
      <div className="time-row">
        <button
          onClick={playing ? onPause : onPlay}
          aria-label={playing ? 'Pause' : 'Play the history'}
          disabled={ready < 2}
        >
          {playing ? 'Pause' : 'Play'}
        </button>
        <span className="time-label" aria-live="polite">
          {formatWorldTime(ma)}
        </span>
        {failed !== undefined ? (
          <span className="small" role="alert">
            The history stopped after {(ready - 1) * frameMyr} million years: {failed}.{' '}
            <button className="link-button" onClick={onRetry}>
              Try again
            </button>
          </span>
        ) : (
          !done && (
            <span className="muted small" role="status">
              Working out the history: {(ready - 1) * frameMyr} of {(total - 1) * frameMyr} million
              years…
            </span>
          )
        )}
      </div>
      <input
        type="range"
        className="time-range"
        aria-label="Time in this world's history"
        aria-valuetext={formatWorldTime(ma)}
        min={0}
        max={total - 1}
        step={1}
        value={frame}
        style={{ '--p': total > 1 ? frame / (total - 1) : 0 } as CSSProperties}
        onChange={(e) => onChange(Math.min(ready - 1, Number(e.target.value)))}
      />
      <div className="time-ticks muted small">
        <span style={{ left: '0%' }}>{(total - 1) * frameMyr} Ma</span>
        <span style={{ left: '50%' }}>{((total - 1) * frameMyr) / 2} Ma</span>
        <span style={{ left: '100%' }}>Now</span>
      </div>
    </div>
  )
}
