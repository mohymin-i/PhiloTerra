import { useState } from 'react'
import { useAppStore } from '../state/store'
import {
  formatYear,
  maToYear,
  nowYear,
  parseYearInput,
  scaleFor,
  type TimeMode,
} from '../time/time'

const STEPS = 10_000

export function TimeSlider() {
  const year = useAppStore((s) => s.year)
  const mode = useAppStore((s) => s.timeMode)
  const { setYear, setTimeMode } = useAppStore.getState()
  const [typed, setTyped] = useState('')
  const [invalid, setInvalid] = useState(false)
  const scale = scaleFor(mode)

  function switchMode(next: TimeMode) {
    if (next === mode) return
    setTimeMode(next)
    // Jump to a sensible moment in the new range.
    setYear(next === 'geologic' ? maToYear(66) : nowYear())
  }

  function submitTyped() {
    const y = parseYearInput(typed)
    if (y === null) {
      setInvalid(true)
      return
    }
    setInvalid(false)
    setTyped('')
    setTimeMode(y < -10_000 ? 'geologic' : 'historical')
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
              setInvalid(false)
            }}
            placeholder="1492, 44 BCE, 66 Ma…"
            aria-label="Go to date"
            aria-invalid={invalid}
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
        value={Math.round(scale.toPosition(year) * STEPS)}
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
            <span>1,000 Ma</span>
            <span>1 Ma</span>
            <span>10 ka</span>
          </>
        )}
      </div>
    </div>
  )
}
