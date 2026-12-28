import { useRef, useState, type CSSProperties, type RefObject } from 'react'
import { useAppStore } from '../state/store'
import {
  BP_REFERENCE_YEAR,
  DEEP_TIME_DEFAULT_MA,
  DEEP_TIME_MAX_YEAR,
  DEEP_TIME_MIN_YEAR,
  formatCalendarYear,
  formatYear,
  GEO_MAX_MA,
  HISTORICAL_MIN_YEAR,
  maToYear,
  nowYear,
  parseYearInput,
  PREHISTORY_DEFAULT_YEAR,
  scaleFor,
  snapToStep,
  stepTime,
  TIME_MODE_NAMES,
  timeModeOf,
  withinDaysOfNow,
  YEAR_LIMIT,
  yearToMa,
  type TimeMode,
} from '../time/time'
import { periodAt } from '../time/periods'
import { useGlide } from '../lib/useGlide'
import { useMediaQuery } from '../lib/useMediaQuery'
import { usePresence } from '../lib/usePresence'
import { ChevronIcon, RedoIcon, UndoIcon } from './icons'
import { PeriodBands } from './PeriodBands'
import { SpeciesKey } from './SpeciesKey'
import { useTimeHistory } from './useTimeHistory'
import { useVelocityTilt } from './useVelocityTilt'

const STEPS = 10_000

/** History ticks: the slider's ends and where its steps change (see timeStep). */
const HISTORY_TICKS = [HISTORICAL_MIN_YEAR, 1, 1400, 1700]

/** Pre-history ticks between the slider's ends (years ago), few enough for a phone. */
const PREHISTORY_TICKS = [1_000_000, 300_000, 50_000]

/** Deep-time ticks between the slider's ends (Ma); the period bands name the stretches between. */
const GEOLOGIC_TICKS = [400, 300, 200]

/** The toggle's buttons, oldest first as time runs along the slider. */
const MODES: TimeMode[] = ['geologic', 'prehistoric', 'historical']

/** Where switching to each lands, and the layer that is its map, if it has one of its own. */
const OPENS: Record<TimeMode, { at: () => number; layer?: string }> = {
  geologic: { at: () => maToYear(DEEP_TIME_DEFAULT_MA), layer: 'deeptime' },
  prehistoric: { at: () => PREHISTORY_DEFAULT_YEAR, layer: 'prehistory' },
  historical: { at: nowYear },
}

/** Where a mode's range ends, on the side a date beyond it lies. */
const LIMITS: Record<TimeMode, (beyond: number) => string> = {
  geologic: () => 'ends 4 million years ago',
  prehistoric: (y) =>
    y < HISTORICAL_MIN_YEAR
      ? 'begins 4 million years ago'
      : `ends in ${formatCalendarYear(HISTORICAL_MIN_YEAR)}`,
  historical: () => `begins in ${formatCalendarYear(HISTORICAL_MIN_YEAR)}`,
}

const PLACEHOLDERS: Record<TimeMode, string> = {
  geologic: '66 Ma, 250 Ma…',
  prehistoric: '8000 BCE, 40 ka…',
  historical: '1492, 44 BCE, 8 April 2024…',
}

/** Where the date box is too narrow for examples (index.css); a date it can't read brings them up. */
const NARROW = '(max-width: 480px)'

/** Arrow keys step through time at its resolution there (a slider step can be shorter). */
const ARROWS: Record<string, 1 | -1> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }

/** ⌘ on Apple devices, Ctrl elsewhere, for the shortcuts' names. */
const MOD = /Mac|iPhone|iPad/.test(globalThis.navigator?.platform ?? '') ? '⌘' : 'Ctrl+'

export function TimeSlider() {
  useTimeHistory()
  const hidden = useAppStore((s) => s.timelineHidden)
  // Its button takes the timeline's place once that has gone.
  const { ref, present, closing } = usePresence<HTMLDivElement>(!hidden)
  // Hiding it and bringing it back swap one button for the other: the focus goes along.
  const [toggled, setToggled] = useState(false)
  const setHidden = (hide: boolean) => {
    setToggled(true)
    useAppStore.getState().setTimelineHidden(hide)
  }
  return present ? (
    <Timeline panel={ref} closing={closing} focusHide={toggled} onHide={() => setHidden(true)} />
  ) : (
    <ShowTimeline focus={toggled} onShow={() => setHidden(false)} />
  )
}

/** The hidden timeline: one button, with the date, that brings it back. */
function ShowTimeline({ focus, onShow }: { focus: boolean; onShow: () => void }) {
  const year = useAppStore((s) => s.year)
  return (
    <button
      className="show-timeline panel"
      onClick={onShow}
      autoFocus={focus}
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
  focusHide,
  onHide,
}: {
  panel: RefObject<HTMLDivElement | null>
  closing: boolean
  focusHide: boolean
  onHide: () => void
}) {
  const year = useAppStore((s) => s.year)
  const mode = timeModeOf(year)
  const { setYear, undoTime, redoTime } = useAppStore.getState()
  const canUndo = useAppStore(
    (s) => s.timeHistory.past.length > 0 || s.year !== s.timeHistory.present,
  )
  const canRedo = useAppStore(
    (s) => s.timeHistory.future.length > 0 && s.year === s.timeHistory.present,
  )
  const [typed, setTyped] = useState('')
  // Why the typed date was turned away, or that it switched the mode, and the
  // moment on screen then: the note goes once the timeline moves on (a drag, Today, Undo).
  const [note, setNote] = useState<{ text: string; year: number; switched?: true } | null>(null)
  const shown = note?.year === year ? note : null
  const rejected = shown !== null && !shown.switched
  const setRejected = (why: string | null) => setNote(why === null ? null : { text: why, year })
  const scale = scaleFor(mode)
  const modeToggle = useGlide<HTMLDivElement>(mode)
  const track = useRef<HTMLDivElement>(null)
  useVelocityTilt(track)
  const narrow = useMediaQuery(NARROW)
  const position = Math.round(scale.toPosition(year) * STEPS)

  /** A link can leave a mode's own map off, and there would be nothing to see. */
  function showLayerOf(next: TimeMode) {
    const { layer } = OPENS[next]
    const { activeLayers, toggleLayer } = useAppStore.getState()
    if (layer && !activeLayers.includes(layer)) toggleLayer(layer)
  }

  function switchMode(next: TimeMode) {
    if (next === mode) return
    setRejected(null)
    showLayerOf(next)
    // The mode follows the year: jump to a moment in the new range.
    setYear(OPENS[next].at())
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
    setRejected(null)
    setTyped('')
    // A date beyond this mode's range takes the slider to the mode it is in, and says so.
    const next = timeModeOf(y)
    if (next !== mode) {
      showLayerOf(next)
      setNote({
        text: `Switched from ${TIME_MODE_NAMES[mode]} to ${TIME_MODE_NAMES[next]}: ${TIME_MODE_NAMES[mode]} ${LIMITS[mode](y)}.`,
        year: y,
        switched: true,
      })
    }
    setYear(y)
  }

  return (
    <section
      className="time-slider panel"
      aria-label="Timeline"
      ref={panel}
      data-closing={closing || undefined}
      inert={closing}
    >
      <div className="time-row">
        <div className="mode-toggle" role="group" aria-label="Time scale" ref={modeToggle}>
          {MODES.map((m) => (
            <button key={m} aria-pressed={mode === m} onClick={() => switchMode(m)}>
              {TIME_MODE_NAMES[m]}
            </button>
          ))}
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
            placeholder={narrow ? 'Go to…' : PLACEHOLDERS[mode]}
            aria-label="Go to date"
            aria-invalid={rejected}
            aria-describedby={rejected ? 'date-rejected' : undefined}
          />
        </form>
        <div className="time-actions">
          {mode === 'historical' && !withinDaysOfNow(year, 1) && (
            <button
              className="today"
              onClick={() => {
                // The button goes once it is today: the focus moves to the slider.
                track.current?.querySelector('input')?.focus()
                setYear(nowYear())
              }}
            >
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
            onClick={onHide}
            autoFocus={focusHide}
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
            // History and pre-history move by their era's step, from days to 50,000 years.
            setYear(mode === 'geologic' ? y : snapToStep(y))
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
            // Within the slider's ends, or a typed date beyond them (in the future).
            const [min, max] = [scale.toYear(0), Math.max(year, scale.toYear(1))]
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
      {mode === 'prehistoric' && <SpeciesKey year={year} />}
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
        ) : mode === 'prehistoric' ? (
          <>
            <span style={{ left: '0%' }}>4 Ma</span>
            {PREHISTORY_TICKS.map((ago) => (
              <span
                key={ago}
                style={{ left: `${scale.toPosition(BP_REFERENCE_YEAR - ago) * 100}%` }}
              >
                {ago === 1_000_000 ? '1 Ma' : ago.toLocaleString('en')}
              </span>
            ))}
            <span style={{ left: '100%' }}>{formatCalendarYear(HISTORICAL_MIN_YEAR)}</span>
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
      {shown && (
        <p
          id={rejected ? 'date-rejected' : undefined}
          className={`time-note small${rejected ? '' : ' time-note-switched'}`}
          role="alert"
        >
          {shown.text}
        </p>
      )}
    </section>
  )
}
