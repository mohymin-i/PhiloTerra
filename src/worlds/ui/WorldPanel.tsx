import { BarChart } from '../../components/charts/BarChart'
import { LineChart } from '../../components/charts/LineChart'
import { QueryStatus } from '../../components/ui'
import { WORLD_HISTORY_RELEASED } from '../../features'
import { compass, formatLatitude, formatLongitude } from '../../lib/geo'
import type { QueryResult } from '../../lib/useQuery'
import {
  convertHeight,
  convertPrecipitation,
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
import { EARTH_ANALOGS, analogTarget, explain, type Analog } from '../explain'
import { formatWorldTime } from '../history'
import { plateName } from '../names'
import type { BoundaryName, Probe, SpotClimate, SpotWater } from '../probe'
import { useWorldStore } from '../store'
import { RIVER_MIN } from '../vectors'
import { CloseIcon } from '../../components/icons'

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

/** Leaves the world for a place on Earth that formed the same way. */
function flyTo(a: Analog) {
  useWorldStore.getState().close()
  useAppStore.getState().goTo(analogTarget(a))
}

/** What kind of place this is and why, and look-alikes on Earth to fly to. */
function Landform({ p, seed, units }: { p: Probe; seed: string; units: Units }) {
  const { title, text } = explain(p, (plate) => plateName(seed, plate), units)
  const analogs = EARTH_ANALOGS[p.landform.kind]
  return (
    <>
      <h4>{title}</h4>
      <p className="small">{text}</p>
      <p className="muted small">On Earth</p>
      <ul className="analogs">
        {analogs.map((a) => (
          <li key={a.name}>
            <button className="menu-item" onClick={() => flyTo(a)}>
              <span>{a.name[0].toUpperCase() + a.name.slice(1)}</span>
              <span className="muted small">{a.blurb}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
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

/** The ocean current at a spot, in a few words. */
function currentText(c: NonNullable<SpotClimate['current']>): string {
  if (c.slack) return 'Barely moving'
  const kind = { warm: 'A warm current', cold: 'A cold current', neutral: 'Flowing' }[c.kind]
  return `${kind} towards the ${compass(c.towards)}`
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** The spot's climate: its zone, seasons, rain and wind, and a chart of the months. */
function ClimateFacts({ c, sea, units }: { c: SpotClimate; sea: boolean; units: Units }) {
  if (c.regime === 'runaway') {
    return (
      <p className="small">
        This close to its star the water has boiled away, and this simple climate model can’t say
        how hot it gets here.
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
        {c.current && (
          <>
            <dt>Current</dt>
            <dd>{currentText(c.current)}</dd>
          </>
        )}
      </dl>
      <p className="chart-title small">Temperature each month</p>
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
      {c.rainMm >= 1 && (
        <>
          <p className="chart-title small">Rain and snow each month</p>
          <BarChart
            label="Average rain and snow each month"
            labels={MONTHS}
            values={c.monthlyRain.map((r) => convertPrecipitation(r, units.precipitation))}
            color="var(--series-1)"
            formatY={(v) =>
              formatInUnit(v, units.precipitation, units.precipitation === 'in' ? 1 : 0)
            }
            height={110}
          />
        </>
      )}
    </>
  )
}

function Facts({ p, ma, seed }: { p: Probe; ma: number; seed: string }) {
  const units = useAppStore((s) => s.units)
  return (
    <>
      {WORLD_HISTORY_RELEASED && <p className="muted small">{formatWorldTime(ma)}</p>}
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
        <dt>Rock</dt>
        <dd>{p.rock}</dd>
        <dt>Age</dt>
        <dd>{formatAge(p.ageMyr)}</dd>
        <dt>Plate</dt>
        <dd>
          {p.plateCount === 1
            ? 'One solid shell'
            : `The ${plateName(seed, p.plate)} Plate (one of ${p.plateCount}), moving ${formatPlateSpeed(p.speedCmPerYear, units)} to the ${compass(p.heading)}`}
        </dd>
        {p.boundary && (
          <>
            <dt>Boundary</dt>
            <dd>{BOUNDARIES[p.boundary]}</dd>
          </>
        )}
      </dl>
      <Landform p={p} seed={seed} units={units} />
      {p.climate && <ClimateFacts c={p.climate} sea={p.elevation < 0} units={units} />}
      {WORLD_HISTORY_RELEASED && <ThroughTime p={p} ma={ma} units={units} />}
    </>
  )
}

/**
 * Where the spot is, by the names on the map: its range and landmass, its
 * ocean or sea, or the sea around an island too small to name.
 */
function placeName(p: Probe): string | null {
  const { land, range, water } = p.place
  if (land) return range ? `${range.name}, ${land.name}` : land.name
  if (!water) return null
  return p.elevation > 0 ? `An island in the ${water.name}` : water.name
}

/** What's at the tapped spot: its height, crust and plate, what kind of place it is, and its climate. */
export function WorldPanel({
  lat,
  lon,
  ma,
  seed,
  query,
  onClose,
}: {
  lat: number
  lon: number
  /** The world's name, which its plates' names come from. */
  seed: string
  /** The moment shown, million years ago. */
  ma: number
  query: QueryResult<Probe>
  onClose: () => void
}) {
  return (
    <aside className="world-panel panel" aria-label="Selected spot">
      <header>
        <div>
          {query.data && placeName(query.data) && <h3>{placeName(query.data)}</h3>}
          <p className="muted small coords">
            {formatLatitude(lat, 2)}, {formatLongitude(lon, 2)}
          </p>
        </div>
        <button className="icon-button" aria-label="Close" onClick={onClose}>
          <CloseIcon />
        </button>
      </header>
      <QueryStatus query={query} empty={null}>
        {(p) => <Facts p={p} ma={ma} seed={seed} />}
      </QueryStatus>
    </aside>
  )
}
