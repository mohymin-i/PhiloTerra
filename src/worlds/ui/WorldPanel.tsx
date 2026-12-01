import { LineChart } from '../../components/charts/LineChart'
import { QueryStatus } from '../../components/ui'
import { compass, formatLatitude, formatLongitude } from '../../lib/geo'
import type { QueryResult } from '../../lib/useQuery'
import {
  convertHeight,
  convertTemperature,
  formatDistance,
  formatFlow,
  formatHeight,
  formatInUnit,
  formatPlateSpeed,
  formatPrecipitation,
  formatTemperature,
  type Units,
} from '../../lib/units'
import { useAppStore } from '../../state/store'
import type { BoundaryName, Probe, SpotClimate, SpotWater } from '../probe'
import { CONTINENTAL_KM } from '../tectonics'
import { formatWorldTime } from '../history'
import { RIVER_MIN } from '../vectors'

const BOUNDARIES: Record<BoundaryName, string> = {
  convergent: 'Plates moving together',
  divergent: 'Plates pulling apart',
  transform: 'Plates sliding past each other',
}

function formatAge(myr: number): string {
  if (myr < 1) return 'Under a million years'
  if (myr < 1000) return `About ${Math.round(myr)} million years`
  return `About ${(myr / 1000).toFixed(1)} billion years`
}

/** Why the ground here sits where it does, in a sentence or two. */
function explanation(p: Probe, units: Units): string {
  if (p.crust === 'oceanic') {
    return (
      'Ocean floor is thin and dense. It forms at ridges where plates pull apart, then cools and ' +
      'sinks as it ages, so the youngest floor sits high along the ridges and the oldest lies deepest.'
    )
  }
  const thicker = p.thicknessKm - CONTINENTAL_KM
  const comparison =
    Math.abs(thicker) < 2
      ? 'about the usual thickness'
      : `${formatDistance(Math.abs(thicker), units)} ${thicker > 0 ? 'thicker' : 'thinner'} than usual`
  return (
    'Continental crust is thick and light, so it floats high on the mantle, like a thick block of ' +
    `wood in water: the thicker the crust, the higher the land. Here it is ${comparison}.`
  )
}

/**
 * What stood at this spot through the history. The spot stays put while the
 * crust drifts past it, so the line shows seas opening, continents arriving
 * and mountains rising and wearing down.
 */
function ThroughTime({ p, ma, units }: { p: Probe; ma: number; units: Units }) {
  const { through } = p
  if (through.ma.length < 2) return null
  return (
    <>
      <p className="chart-title small">Height here through time</p>
      <LineChart
        x={through.ma.map((m) => -m)}
        series={[
          {
            name: 'Height',
            color: 'var(--series-1)',
            values: through.elevation.map((e) => convertHeight(e, units.height)),
          },
        ]}
        formatX={(x) => (x === 0 ? 'Now' : `${-x} Ma`)}
        formatY={(y) => formatInUnit(y, units.height)}
        label={`Height at this spot over the last ${through.ma[0]} million years`}
        markX={-ma}
        referenceY={{ value: 0, label: 'Sea level' }}
      />
      <p className="muted small">
        The spot stays put while the crust drifts past it: watch seas open, continents arrive and
        mountains rise and wear down.
      </p>
    </>
  )
}

/** Where a spot's water goes, in a sentence. */
function waterText(w: SpotWater, units: Units): string {
  const onward = {
    sea: 'to the sea',
    'salt lake': 'into a salt lake with no outlet',
    'dry basin': 'into a basin with no outlet, where it dries up',
  }[w.endsIn]
  if (w.lake === 'salt') {
    return 'A salt lake: no river leaves it, so its water only evaporates, leaving the salt behind'
  }
  if (w.lake === 'fresh') return `A lake that overflows, its river running on ${onward}`
  if (w.flow >= RIVER_MIN) return `A river carrying ${formatFlow(w.flow, units)} ${onward}`
  if (w.runoffMm < 1) return 'Almost all the rain evaporates again'
  return `${formatPrecipitation(w.runoffMm, units)} a year runs off, ${onward}`
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** The spot's climate: its zone, seasons, rain and wind, and a chart of the months. */
function ClimateFacts({ c, sea, units }: { c: SpotClimate; sea: boolean; units: Units }) {
  if (c.regime === 'runaway') {
    return (
      <p className="small">
        Too hot for oceans: this close to its star the water has boiled away, and this simple
        climate model can’t say how hot it gets here.
      </p>
    )
  }
  const coldest = Math.min(...c.monthly)
  const warmest = Math.max(...c.monthly)
  return (
    <>
      <h4>Climate</h4>
      <dl className="facts">
        <dt>Zone</dt>
        <dd>
          {/* Köppen zones are for land; at sea, say what covers the water. */}
          {sea
            ? c.ice
              ? 'Sea ice all year'
              : 'Open sea'
            : c.ice
              ? `Ice all year (${c.zone.code})`
              : `${c.zone.name} (${c.zone.code})`}
        </dd>
        <dt>Temperature</dt>
        <dd>
          {formatTemperature(coldest, units)} to {formatTemperature(warmest, units)} through the
          year
        </dd>
        <dt>Rain and snow</dt>
        <dd>{formatPrecipitation(c.rainMm, units)} a year</dd>
        {c.water && (
          <>
            <dt>Water</dt>
            <dd>{waterText(c.water, units)}</dd>
          </>
        )}
        <dt>Wind</dt>
        <dd>Mostly from the {compass(c.windFrom)}</dd>
      </dl>
      <LineChart
        x={c.monthly.map((_, m) => m)}
        series={[
          {
            name: 'Temperature',
            color: 'var(--series-1)',
            values: c.monthly.map((t) => convertTemperature(t, units.temperature)),
          },
        ]}
        formatX={(m) => MONTHS[m] ?? ''}
        xTicks={[0, 3, 6, 9]}
        formatY={(t) => formatInUnit(t, units.temperature)}
        label="Average temperature each month"
        height={110}
      />
    </>
  )
}

function Facts({ p, ma }: { p: Probe; ma: number }) {
  const units = useAppStore((s) => s.units)
  return (
    <>
      <p className="muted small">{formatWorldTime(ma)}</p>
      <dl className="facts">
        <dt>Height</dt>
        <dd>
          {formatHeight(p.elevation, units)} {p.elevation >= 0 ? 'above' : 'below'} sea level
        </dd>
        <dt>Crust</dt>
        <dd>
          {p.crust === 'continental' ? 'Continental' : 'Ocean floor'},{' '}
          {formatDistance(p.thicknessKm, units)} thick
        </dd>
        <dt>Age</dt>
        <dd>{formatAge(p.ageMyr)}</dd>
        <dt>Plate</dt>
        <dd>
          {p.plateCount === 1
            ? 'One solid shell'
            : `${p.plate + 1} of ${p.plateCount}, moving ${formatPlateSpeed(p.speedCmPerYear, units)} to the ${compass(p.heading)}`}
        </dd>
        {p.boundary && (
          <>
            <dt>Boundary</dt>
            <dd>{BOUNDARIES[p.boundary]}</dd>
          </>
        )}
      </dl>
      <p className="small">{explanation(p, units)}</p>
      {p.plateCount === 1 && (
        <p className="small">
          This planet is too small to keep plates moving: its interior has cooled too much, so the
          crust is one solid shell, as on Mars.
        </p>
      )}
      {p.climate && <ClimateFacts c={p.climate} sea={p.elevation < 0} units={units} />}
      <ThroughTime p={p} ma={ma} units={units} />
    </>
  )
}

/** What's at the tapped spot: its height, its crust and its plate. */
export function WorldPanel({
  lat,
  lon,
  ma,
  query,
  onClose,
}: {
  lat: number
  lon: number
  /** The moment shown, million years ago. */
  ma: number
  query: QueryResult<Probe>
  onClose: () => void
}) {
  return (
    <aside className="world-panel panel" aria-label="Selected spot">
      <header>
        <p className="muted small coords">
          {formatLatitude(lat, 2)}, {formatLongitude(lon, 2)}
        </p>
        <button aria-label="Close" onClick={onClose}>
          ×
        </button>
      </header>
      <QueryStatus query={query} empty={null}>
        {(p) => <Facts p={p} ma={ma} />}
      </QueryStatus>
    </aside>
  )
}
