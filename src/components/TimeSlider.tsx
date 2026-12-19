import { useRef, useState, type CSSProperties, type RefObject } from 'react'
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
  withinDaysOfNow,
  YEAR_LIMIT,
  yearToMa,
  type TimeMode,
} from '../time/time'
import { periodAt } from '../time/periods'
import { useGlide } from '../lib/useGlide'
import { usePresence } from '../lib/usePresence'
import { ChevronIcon, RedoIcon, UndoIcon } from './icons'
import { PeriodBands } from './PeriodBands'
import { useTimeHistory } from './useTimeHistory'
import { useVelocityTilt } from './useVelocityTilt'

const STEPS = 10_000

/** History ticks: the slider's ends and where its steps change (see timeStep). */
const HISTORY_TICKS = [SLIDER_MIN_YEAR, 1, 1400, 1700]

/** Deep-time ticks between the slider's ends (Ma); the period bands name the stretches between. */
const GEOLOGIC_TICKS = [400, 300, 200]

/** Arrow keys step through time at its resolution there (a slider step can be shorter). */
const ARROWS: Record<string, 1 | -1> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }

/** ⌘ on Apple devices, Ctrl elsewhere, for the shortcuts' names. */
const MOD = /Mac|iPhone|iPad/.test(globalThis.navigator?.platform ?? '') ? '⌘' : 'Ctrl+'

export function TimeSlider() {
  useTimeHistory()
  const hidden = useAppStore((s) => s.timelineHidden)
  // Its button takes the timeline's place once that has gone.
  const { ref, present, closing } = usePresence<HTMLDivElement>(!hidden)
  return present ? <Timeline panel={ref} closing={closing} /> : <ShowTimeline />
}

/** The hidden timeline: one button, with the date, that brings it back. */
function ShowTimeline() {
  const year = useAppStore((s) => s.year)
  return (
    <button
      className="show-timeline panel"
      onClick={() => useAppStore.getState().setTimelineHidden(false)}
      aria-label={`Show the timeline (${formatYear(year)})`}
    >
      <ChevronIcon up />
      <span className="time-label">{formatYear(year)}</span>
    </button>
  )
}

function Timeline({
  panel,
  closing,
}: {
  panel: RefObject<HTMLDivElement | null>
  closing: boolean
}) {
  const year = useAppStore((s) => s.year)
  const mode = timeModeOf(year)
  const { setYear, undoTime, redoTime, setTimelineHidden } = useAppStore.getState()
  const canUndo = useAppStore(
    (s) => s.timeHistory.past.length > 0 || s.year !== s.timeHistory.present,
  )
  const canRedo = useAppStore(
    (s) => s.timeHistory.future.length > 0 && s.year === s.timeHistory.present,
  )
  const [typed, setTyped] = useState('')
  // Why the typed date was turned away, and the moment on screen then: the
  // note goes once the timeline moves on (a drag, Today, Undo).
  const [turnedAway, setTurnedAway] = useState<{ why: string; year: number } | null>(null)
  const rejected = turnedAway?.year === year ? turnedAway.why : null
  const setRejected = (why: string | null) => setTurnedAway(why === null ? null : { why, year })
  const scale = scaleFor(mode)
  const modeToggle = useGlide<HTMLDivElement>(mode)
  const track = useRef<HTMLDivElement>(null)
  useVelocityTilt(track)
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
    <div
      className="time-slider panel"
      ref={panel}
      data-closing={closing || undefined}
      inert={closing}
    >
      <div className="time-row">
        <div className="mode-toggle" role="group" aria-label="Time scale" ref={modeToggle}>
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
        <div className="time-actions">
          {mode === 'historical' && !withinDaysOfNow(year, 1) && (
            <button className="today" onClick={() => setYear(nowYear())}>
              Today
            </button>
          )}
          <button
            className="icon-button"
            onClick={undoTime}
            disabled={!canUndo}
            aria-label="Undo"
            title={`Back to the moment before (${MOD}Z)`}
          >
            <UndoIcon />
          </button>
          <button
            className="icon-button"
            onClick={redoTime}
            disabled={!canRedo}
            aria-label="Redo"
            title={`Forward again (${MOD === '⌘' ? '⇧⌘Z' : 'Ctrl+Shift+Z'})`}
          >
            <RedoIcon />
          </button>
          <button
            className="icon-button"
            onClick={() => setTimelineHidden(true)}
            aria-label="Hide the timeline"
            title="Hide the timeline"
          >
            <ChevronIcon />
          </button>
        </div>
      </div>
      {/* How far along the thumb is (--p): the accent fill and the date bubble follow it. */}
      <div className="time-track" ref={track} style={{ '--p': position / STEPS } as CSSProperties}>
        {/* The date over the thumb while it is dragged (the output above says it for screen readers). */}
        <span className="time-bubble" aria-hidden="true">
          {formatYear(year)}
        </span>
        <input
          type="range"
          className="time-range"
          min={0}
          max={STEPS}
          value={position}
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
      </div>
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
