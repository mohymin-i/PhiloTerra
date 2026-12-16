import type { CSSProperties } from 'react'
import { Toggle } from '../../components/ui'
import { formatTemperature } from '../../lib/units'
import { useAppStore } from '../../state/store'
import {
  RANGES,
  SEED_PATTERN,
  STARS,
  STAR_TYPES,
  derive,
  type Atmosphere,
  type StarType,
  type WorldParams,
} from '../params'
import { CloseIcon } from '../../components/icons'

/** A logarithmic slider position (0–1000) for a value in [min, max], and back. */
const toLog = (v: number, [min, max]: readonly [number, number]) =>
  (1000 * Math.log(v / min)) / Math.log(max / min)
const fromLog = (p: number, [min, max]: readonly [number, number]) =>
  min * Math.pow(max / min, p / 1000)
const round = (v: number, digits: number) => Number(v.toFixed(digits))

function Slider({
  label,
  value,
  shown,
  min,
  max,
  step,
  onChange,
  disabled,
  note,
  track,
}: {
  label: string
  value: number
  shown: string
  min: number
  max: number
  step: number
  onChange: (v: number) => void
  disabled?: boolean
  note?: string
  /** A background for the track (the habitable zone on the distance slider). */
  track?: string
}) {
  return (
    <label className="world-control">
      <span>
        {label} <strong>{shown}</strong>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-valuetext={shown}
        style={{ '--p': (value - min) / (max - min), '--zone': track } as CSSProperties}
        className={track ? 'with-zone' : undefined}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {note && <span className="muted small">{note}</span>}
    </label>
  )
}

/**
 * The planet's settings and what follows from them. Changes to the name,
 * size, water or plates rebuild the world's history; the others only
 * change its climate (and these readouts).
 */
export function WorldControls({
  params,
  onChange,
  onClose,
}: {
  params: WorldParams
  onChange: (params: WorldParams) => void
  onClose: () => void
}) {
  const units = useAppStore((s) => s.units)
  const d = derive(params)
  const set = (patch: Partial<WorldParams>) => onChange({ ...params, ...patch })
  const [inner, outer] = d.habitableZone
  const zone = `linear-gradient(to right, transparent ${toLog(inner, RANGES.distanceAu) / 10}%, var(--zone-fill) ${toLog(inner, RANGES.distanceAu) / 10}%, var(--zone-fill) ${toLog(outer, RANGES.distanceAu) / 10}%, transparent ${toLog(outer, RANGES.distanceAu) / 10}%)`
  const place =
    params.distanceAu < inner
      ? 'This close, its oceans would boil away in a runaway greenhouse, as on Venus.'
      : params.distanceAu > outer
        ? 'This far out, even a thick CO₂ atmosphere couldn’t keep water from freezing.'
        : 'It’s in the habitable zone, where water can stay liquid.'

  return (
    <aside className="world-about world-controls panel" aria-label="The planet's settings">
      <header>
        <h3>Planet</h3>
        <button className="icon-button" aria-label="Close" onClick={onClose}>
          <CloseIcon />
        </button>
      </header>

      <h4>Star</h4>
      <label className="world-control">
        <span>Type</span>
        <select
          value={params.star}
          onChange={(e) => set({ star: e.target.value as StarType })}
          aria-label="Star type"
        >
          {STAR_TYPES.map((t) => (
            <option key={t} value={t}>
              {STARS[t].name}
            </option>
          ))}
        </select>
      </label>
      <Slider
        label="Distance"
        value={round(toLog(params.distanceAu, RANGES.distanceAu), 0)}
        shown={`${round(params.distanceAu, 3)} AU`}
        min={0}
        max={1000}
        step={1}
        onChange={(p) => set({ distanceAu: round(fromLog(p, RANGES.distanceAu), 3) })}
        note={`The habitable zone (shaded) runs from ${round(inner, 2)} to ${round(outer, 2)} AU. ${place}`}
        track={zone}
      />

      <h4>Planet</h4>
      <Slider
        label="Size"
        value={params.radiusEarths}
        shown={`${params.radiusEarths}× Earth`}
        min={RANGES.radiusEarths[0]}
        max={RANGES.radiusEarths[1]}
        step={0.05}
        onChange={(v) => set({ radiusEarths: round(v, 2) })}
        note={
          d.tectonics === 'stagnant-lid'
            ? 'It’s too small to keep plates moving, so its crust is one solid shell, like Mars’s.'
            : `Gravity ${round(d.gravity / 9.81, 2)}× Earth’s.`
        }
      />
      <Slider
        label="Day"
        value={round(toLog(params.dayHours, RANGES.dayHours), 0)}
        shown={d.tidallyLocked ? 'locked' : `${round(params.dayHours, 1)} hours`}
        min={0}
        max={1000}
        step={1}
        disabled={d.tidallyLocked}
        onChange={(p) => set({ dayHours: round(fromLog(p, RANGES.dayHours), 1) })}
        note={
          d.tidallyLocked
            ? 'Tides have stopped its spin, so one side always faces the star (it’s tidally locked).'
            : `${d.circulationCells} wind belt${d.circulationCells === 1 ? '' : 's'} in each hemisphere (Earth has 3).`
        }
      />
      <Slider
        label="Tilt"
        value={params.tiltDeg}
        shown={`${params.tiltDeg}°`}
        min={RANGES.tiltDeg[0]}
        max={RANGES.tiltDeg[1]}
        step={0.5}
        onChange={(v) => set({ tiltDeg: v })}
        note="The tilt sets the seasons: Earth’s 23.4° gives it summer and winter."
      />
      <Slider
        label="Water"
        value={params.waterPct}
        shown={`${params.waterPct}% ocean`}
        min={RANGES.waterPct[0]}
        max={RANGES.waterPct[1]}
        step={1}
        onChange={(v) => set({ waterPct: v })}
      />
      <div className="world-control">
        <span>Atmosphere</span>
        <Toggle<Atmosphere>
          label="Atmosphere"
          value={params.air}
          onChange={(air) => set({ air })}
          options={[
            { value: 'thin', label: 'Thin (Mars)' },
            { value: 'earth', label: 'Earth' },
            { value: 'thick', label: 'Thick' },
          ]}
        />
      </div>

      <h4>Geology</h4>
      <Slider
        label="Plates"
        value={params.plates}
        shown={String(params.plates)}
        min={RANGES.plates[0]}
        max={RANGES.plates[1]}
        step={1}
        disabled={d.tectonics === 'stagnant-lid'}
        onChange={(v) => set({ plates: v })}
      />
      <label className="world-control">
        <span>Name (it also seeds the world)</span>
        <input
          key={params.seed}
          defaultValue={params.seed}
          maxLength={24}
          onBlur={(e) => {
            const seed = e.target.value.trim()
            if (SEED_PATTERN.test(seed) && seed !== params.seed) set({ seed })
            else e.target.value = params.seed
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
        />
      </label>

      <h4>What follows</h4>
      <dl className="facts">
        <dt>Year</dt>
        <dd>{Math.round(d.yearDays).toLocaleString()} Earth days</dd>
        <dt>Mean temperature</dt>
        <dd>
          {formatTemperature(d.meanTemperatureC, units)} (before oceans, ice and clouds have their
          say)
        </dd>
        <dt>The star</dt>
        <dd>
          Looks {round(d.starApparentSize, 2)}× as wide as the Sun from Earth; shines steadily for{' '}
          {d.star.lifetimeGyr >= 100
            ? 'hundreds of billions of years'
            : `about ${round(d.star.lifetimeGyr, 1)} billion years`}
        </dd>
      </dl>
    </aside>
  )
}
