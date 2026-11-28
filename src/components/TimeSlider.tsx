import { useState, type CSSProperties } from 'react'
import { accuracyWarning } from '../data/deepTime'
import { DEEP_TIME_RELEASED } from '../features'
import { useAppStore } from '../state/store'
import {
  formatYear,
  GEO_MAX_MA,
  HISTORICAL_MIN_YEAR,
  maToYear,
  nowYear,
  parseYearInput,
  scaleFor,
  yearToMa,
  type TimeMode,
} from '../time/time'

const STEPS = 10_000

export function TimeSlider() {
  const year = useAppStore((s) => s.year)
  const mode = useAppStore((s) => s.timeMode)
  const { setYear, setTimeMode } = useAppStore.getState()
  const [typed, setTyped] = useState('')
  // Why the typed date was turned away, or null.
  const [rejected, setRejected] = useState<string | null>(null)
  const scale = scaleFor(mode)
  const position = Math.round(scale.toPosition(year) * STEPS)
  // The slider stops at GEO_MAX_MA; earlier dates can be typed in, with a warning.
  const warning = accuracyWarning(yearToMa(year))

  function switchMode(next: TimeMode) {
    if (next === mode) return
    setTimeMode(next)
    // Jump to a sensible moment in the new range.
    setYear(next === 'geologic' ? maToYear(66) : nowYear())
  }

  function submitTyped() {
    const y = parseYearInput(typed)
    if (y === null) {
      setRejected('Try a year like 1492 or 44 BCE, or a date like 2024-04-08.')
      return
    }
    // Dates before the History slider belong to deep time, which is shelved for now.
    if (!DEEP_TIME_RELEASED && y < HISTORICAL_MIN_YEAR) {
      setRejected('Dates before 10,000 BCE aren’t available yet.')
      return
    }
    setRejected(null)
    setTyped('')
    setTimeMode(y < HISTORICAL_MIN_YEAR ? 'geologic' : 'historical')
    setYear(y)
  }

  return (
    <div className="time-slider panel">
      <div className="time-row">
        {/* With deep time shelved there is only one scale, so no toggle. */}
        {DEEP_TIME_RELEASED && (
          <div className="mode-toggle" role="group" aria-label="Time scale">
            <button aria-pressed={mode === 'historical'} onClick={() => switchMode('historical')}>
              History
            </button>
            <button aria-pressed={mode === 'geologic'} onClick={() => switchMode('geologic')}>
              Deep time
            </button>
          </div>
        )}
        <output className="time-label">{formatYear(year)}</output>
        <form
          className="time-input"
          onSubmit={(e) => {
            e.preventDefault()
            submitTyped()
          }}
        >
          <input
            value={typed}
            onChange={(e) => {
              setTyped(e.target.value)
              setRejected(null)
            }}
            placeholder={DEEP_TIME_RELEASED ? '1492, 44 BCE, 66 Ma…' : '1492, 44 BCE…'}
            aria-label="Go to date"
            aria-invalid={rejected !== null}
            aria-describedby={rejected ? 'date-rejected' : undefined}
          />
        </form>
        <button
          onClick={() => {
            setTimeMode('historical')
            setYear(nowYear())
          }}
        >
          Now
        </button>
      </div>
      <input
        type="range"
        className="time-range"
        min={0}
        max={STEPS}
        value={position}
        // How far the gold fill reaches along the track (index.css).
        style={{ '--p': position / STEPS } as CSSProperties}
        onChange={(e) => setYear(scale.toYear(Number(e.target.value) / STEPS))}
        aria-label="Time"
        aria-valuetext={formatYear(year)}
      />
      <div className="time-ticks muted small">
        {mode === 'historical' ? (
          <>
            <span>10,000 BCE</span>
            <span>1 CE</span>
            <span>1900</span>
            <span>3000</span>
          </>
        ) : (
          <>
            <span>{GEO_MAX_MA} Ma</span>
            <span>1 Ma</span>
            <span>10 ka</span>
          </>
        )}
      </div>
      {rejected && (
        <p id="date-rejected" className="time-note small" role="alert">
          {rejected}
        </p>
      )}
      {warning && (
        <p className="time-warning small" role="status">
          {warning}
        </p>
      )}
    </div>
  )
}
