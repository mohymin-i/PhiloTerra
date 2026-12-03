import { useState, type CSSProperties } from 'react'
import { accuracyWarning } from '../data/deepTime'
import { DEEP_TIME_RELEASED } from '../features'
import { useAppStore } from '../state/store'
import {
  formatCalendarYear,
  formatYear,
  GEO_MAX_MA,
  HISTORICAL_MIN_YEAR,
  maToYear,
  nowYear,
  parseYearInput,
  scaleFor,
  SLIDER_MIN_YEAR,
  snapToStep,
  stepTime,
  YEAR_LIMIT,
  yearToMa,
  type TimeMode,
} from '../time/time'

const STEPS = 10_000

/** History ticks: the slider's ends and where its steps change (see timeStep). */
const HISTORY_TICKS = [SLIDER_MIN_YEAR, 1, 1400, 1700]

/** Arrow keys step through time at its resolution there (a slider step can be shorter). */
const ARROWS: Record<string, 1 | -1> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }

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
      setRejected('Try a year like 1492 or 44 BCE, or a date like 8 April 2024.')
      return
    }
    // Dates before the History slider belong to deep time, which is shelved for now.
    if (!DEEP_TIME_RELEASED && y < HISTORICAL_MIN_YEAR) {
      setRejected('Dates before 10,000 BCE aren’t available yet.')
      return
    }
    if (y >= YEAR_LIMIT) {
      setRejected('Dates after the year 9999 aren’t available.')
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
        onChange={(e) => {
          const y = scale.toYear(Number(e.target.value) / STEPS)
          // History moves by its era's step: days, months, years or decades.
          setYear(mode === 'historical' ? snapToStep(y) : y)
        }}
        onKeyDown={(e) => {
          const direction = ARROWS[e.key]
          if (mode !== 'historical' || !direction) return
          e.preventDefault()
          const next = stepTime(year, direction)
          // Within the slider's ends (4000 BCE, now), or a typed date beyond them.
          const [min, max] = [Math.min(year, SLIDER_MIN_YEAR), Math.max(year, nowYear())]
          setYear(Math.min(Math.max(next, min), max))
        }}
        aria-label="Time"
        aria-valuetext={formatYear(year)}
      />
      <div className="time-ticks muted small">
        {mode === 'historical' ? (
          <>
            {HISTORY_TICKS.map((y) => (
              <span key={y} style={{ left: `${scale.toPosition(y) * 100}%` }}>
                {y === 1 ? '1 CE' : formatCalendarYear(y)}
              </span>
            ))}
            <span style={{ left: '100%' }}>{formatCalendarYear(nowYear())}</span>
          </>
        ) : (
          <>
            <span style={{ left: '0%' }}>{GEO_MAX_MA} Ma</span>
            <span style={{ left: `${scale.toPosition(maToYear(1)) * 100}%` }}>1 Ma</span>
            <span style={{ left: '100%' }}>10 ka</span>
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
