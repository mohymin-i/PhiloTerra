import { useState, type CSSProperties } from 'react'
import { useAppStore } from '../state/store'
import {
  formatCalendarYear,
  DEEP_TIME_DEFAULT_MA,
  DEEP_TIME_MAX_YEAR,
  DEEP_TIME_MIN_YEAR,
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
  timeModeOf,
  YEAR_LIMIT,
  yearToMa,
  type TimeMode,
} from '../time/time'
import { periodAt } from '../time/periods'
import { PeriodBands } from './PeriodBands'

const STEPS = 10_000

/** History ticks: the slider's ends and where its steps change (see timeStep). */
const HISTORY_TICKS = [SLIDER_MIN_YEAR, 1, 1400, 1700]

/** Deep-time ticks between the slider's ends (Ma); the period bands name the stretches between. */
const GEOLOGIC_TICKS = [400, 300, 200]

/** Arrow keys step through time at its resolution there (a slider step can be shorter). */
const ARROWS: Record<string, 1 | -1> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }

export function TimeSlider() {
  const year = useAppStore((s) => s.year)
  const mode = timeModeOf(year)
  const { setYear } = useAppStore.getState()
  const [typed, setTyped] = useState('')
  // Why the typed date was turned away, or null.
  const [rejected, setRejected] = useState<string | null>(null)
  const scale = scaleFor(mode)
  const position = Math.round(scale.toPosition(year) * STEPS)

  function switchMode(next: TimeMode) {
    if (next === mode) return
    setRejected(null)
    // The mode follows the year: jump to a moment in the new range.
    setYear(next === 'geologic' ? maToYear(DEEP_TIME_DEFAULT_MA) : nowYear())
  }

  function submitTyped() {
    const y = parseYearInput(typed)
    if (y === null) {
      setRejected('Try a year like 1492 or 44 BCE, or a date like 8 April 2024.')
      return
    }
    if (y < DEEP_TIME_MIN_YEAR) {
      setRejected(`The maps reach back ${GEO_MAX_MA} million years, to the start of the Cambrian.`)
      return
    }
    if (y >= YEAR_LIMIT) {
      setRejected('Dates after the year 9999 aren’t available.')
      return
    }
    // Each mode keeps to its own range: crossing over takes the toggle.
    if (timeModeOf(y) !== mode) {
      setRejected(
        mode === 'historical'
          ? `History begins in ${formatCalendarYear(HISTORICAL_MIN_YEAR)}: switch to Deep time for earlier dates.`
          : `Deep time ends where history begins, in ${formatCalendarYear(HISTORICAL_MIN_YEAR)}: switch to History for later dates.`,
      )
      return
    }
    setRejected(null)
    setTyped('')
    setYear(y)
  }

  return (
    <div className="time-slider panel">
      <div className="time-row">
        <div className="mode-toggle" role="group" aria-label="Time scale">
          <button aria-pressed={mode === 'historical'} onClick={() => switchMode('historical')}>
            History
          </button>
          <button aria-pressed={mode === 'geologic'} onClick={() => switchMode('geologic')}>
            Deep time
          </button>
        </div>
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
            placeholder={mode === 'historical' ? '1492, 44 BCE, 8 April 2024…' : '66 Ma, 250 Ma…'}
            aria-label="Go to date"
            aria-invalid={rejected !== null}
            aria-describedby={rejected ? 'date-rejected' : undefined}
          />
        </form>
        {mode === 'historical' && <button onClick={() => setYear(nowYear())}>Now</button>}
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
          if (!direction) return
          e.preventDefault()
          if (mode === 'geologic') {
            // A million years a step (finer steps would show the same snapped map).
            const ma = Math.round(yearToMa(year)) - direction
            setYear(Math.min(Math.max(maToYear(ma), scale.toYear(0)), scale.toYear(1)))
            return
          }
          const next = stepTime(year, direction)
          // Within the slider's ends (4000 BCE, now), or a typed date beyond them.
          const [min, max] = [Math.min(year, SLIDER_MIN_YEAR), Math.max(year, nowYear())]
          setYear(Math.min(Math.max(next, min), max))
        }}
        aria-label="Time"
        aria-valuetext={
          mode === 'geologic'
            ? [formatYear(year), periodAt(yearToMa(year))?.name].filter(Boolean).join(', ')
            : formatYear(year)
        }
      />
      {mode === 'geologic' && <PeriodBands scale={scale} />}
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
            {GEOLOGIC_TICKS.map((ma) => (
              <span key={ma} style={{ left: `${scale.toPosition(maToYear(ma)) * 100}%` }}>
                {ma} Ma
              </span>
            ))}
            <span style={{ left: '100%' }}>{formatYear(DEEP_TIME_MAX_YEAR)}</span>
          </>
        )}
      </div>
      {rejected && (
        <p id="date-rejected" className="time-note small" role="alert">
          {rejected}
        </p>
      )}
    </div>
  )
}
