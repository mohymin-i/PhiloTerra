import type { ReactNode } from 'react'
import { QueryStatus } from '../../components/ui'
import {
  formatArea,
  formatDistance,
  formatFlow,
  formatHeight,
  formatPlateSpeed,
  formatPrecipitation,
  formatTemperature,
  type Units,
} from '../../lib/units'
import type { QueryResult } from '../../lib/useQuery'
import { useAppStore } from '../../state/store'
import { EARTH, type Almanac, type Extreme, type Peak, type Place } from '../almanac'
import type { KoppenGroup } from '../biomes'
import { LANDFORM_TITLES } from '../explain'
import { derive, type WorldParams } from '../params'
import { CloseIcon } from '../../components/icons'

/** How closely the map shows a place: a whole continent or ocean, or one spot. */
const AREA_ZOOM = 2
const SPOT_ZOOM = 4

type Show = (place: Place, zoom: number) => void

const GROUPS: { group: KoppenGroup; name: string }[] = [
  { group: 'A', name: 'Tropical' },
  { group: 'B', name: 'Dry' },
  { group: 'C', name: 'Temperate' },
  { group: 'D', name: 'Continental' },
  { group: 'E', name: 'Polar' },
]

/** A share as a whole percentage, or "under 1%" when it is that small but not nothing. */
function percent(share: number): string {
  if (share > 0 && share < 0.01) return 'under 1%'
  return `${Math.round(share * 100)}%`
}

/** Where a place is, by the names on the map. */
function where(p: Place): string | undefined {
  if (p.range && p.land) return `${p.range}, ${p.land}`
  if (p.land) return p.land
  return p.water
}

/** One place: picking it shows it on the map, with its panel. */
function Item({
  name,
  detail,
  onPick,
}: {
  name: ReactNode
  detail?: ReactNode
  onPick: () => void
}) {
  return (
    <li>
      <button className="menu-item" onClick={onPick}>
        <span>{name}</span>
        {detail && <span className="muted small">{detail}</span>}
      </button>
    </li>
  )
}

function Places({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <p className="muted small">{title}</p>
      <ul className="places">{children}</ul>
    </>
  )
}

function PlanetFacts({ a, params, units }: { a: Almanac; params: WorldParams; units: Units }) {
  const d = derive(params)
  return (
    <section>
      <h4>The planet</h4>
      <dl className="facts">
        <dt>Size</dt>
        <dd>
          {params.radiusEarths}× Earth’s radius ({formatDistance(d.radiusKm, units)}), with{' '}
          {formatArea(a.areaKm2, units)} of surface
        </dd>
        <dt>Gravity</dt>
        <dd>{Number((d.gravity / 9.81).toFixed(2))}× Earth’s</dd>
        <dt>Day</dt>
        <dd>
          {d.tidallyLocked ? 'One side always faces its star' : `${params.dayHours} hours long`}
        </dd>
        <dt>Year</dt>
        <dd>{Math.round(d.yearDays).toLocaleString()} Earth days</dd>
        <dt>Life</dt>
        <dd>
          {params.life
            ? 'Plants grow wherever the climate lets them'
            : 'None: the land is bare rock, sand and mud'}
        </dd>
      </dl>
    </section>
  )
}

function LandAndSea({ a, show, units }: { a: Almanac; show: Show; units: Units }) {
  const size = (share: number, km2: number) => `${formatArea(km2, units)}, ${percent(share)}`
  return (
    <section>
      <h4>Land and sea</h4>
      <p className="small">
        {percent(a.landShare)} of the surface is land (Earth: {percent(EARTH.landShare)}). Land
        stands above the sea where the crust is thick and light; the sea floor is thin, dense crust.
      </p>
      {a.continents.length > 0 && (
        <Places title="Continents, biggest first">
          {a.continents.map((c) => (
            <Item
              key={c.name}
              name={c.name}
              detail={`${size(c.share, c.areaKm2)} of the surface`}
              onPick={() => show(c, AREA_ZOOM)}
            />
          ))}
        </Places>
      )}
      {a.islands.length > 0 && (
        <Places
          title={
            a.islandCount > a.islands.length
              ? `The biggest of ${a.islandCount} named islands`
              : 'Named islands'
          }
        >
          {a.islands.map((i) => (
            <Item
              key={i.name}
              name={i.name}
              detail={formatArea(i.areaKm2, units)}
              onPick={() => show(i, SPOT_ZOOM)}
            />
          ))}
        </Places>
      )}
      {a.waters.length > 0 && (
        <Places title="Oceans and seas, biggest first">
          {a.waters.map((w) => (
            <Item
              key={w.name}
              name={w.name}
              detail={`${size(w.share, w.areaKm2)} of the surface`}
              onPick={() => show(w, AREA_ZOOM)}
            />
          ))}
        </Places>
      )}
    </section>
  )
}

function Heights({ a, show, units }: { a: Almanac; show: Show; units: Units }) {
  // On a planet in one piece only its giant volcanoes are explained by a landform (explain.ts).
  const setting = (p: Peak) =>
    a.plates.length > 1 || p.landform === 'shield-volcano' ? LANDFORM_TITLES[p.landform] : undefined
  const joined = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(' · ')
  const spot = (p: Peak) => joined(setting(p), where(p))
  return (
    <section>
      <h4>Heights and depths</h4>
      <p className="small">
        Heights are averaged over about {formatDistance(a.cellKm, units)}, with texture on top, so
        set them beside Earth’s ground averaged the same way: its highest is{' '}
        {formatHeight(EARTH.highestM, units)} (Everest itself is{' '}
        {formatHeight(EARTH.everestM, units)}) and its deepest {formatHeight(EARTH.deepestM, units)}{' '}
        down.
      </p>
      <ul className="places">
        <Item
          name={`Highest: ${formatHeight(a.highest.heightM, units)}`}
          detail={spot(a.highest)}
          onPick={() => show(a.highest, SPOT_ZOOM)}
        />
        <Item
          name={`Deepest: ${formatHeight(a.deepest.heightM, units)} below the sea`}
          detail={spot(a.deepest)}
          onPick={() => show(a.deepest, SPOT_ZOOM)}
        />
      </ul>
      {a.ranges.length > 0 && (
        <Places title="Biggest mountain ranges, at their highest">
          {a.ranges.map((r) => (
            <Item
              key={r.name}
              name={`${r.name}: ${formatHeight(r.highest.heightM, units)}`}
              detail={joined(setting(r.highest), r.land, formatArea(r.areaKm2, units))}
              onPick={() => show(r.highest, SPOT_ZOOM)}
            />
          ))}
        </Places>
      )}
    </section>
  )
}

function Plates({ a, show, units }: { a: Almanac; show: Show; units: Units }) {
  if (a.plates.length === 1) {
    return (
      <section>
        <h4>Plates</h4>
        <p className="small">
          The crust is one solid shell, since the planet is too small to keep plates moving, as on
          Mars.
        </p>
      </section>
    )
  }
  /** To the nearest 1,000 km: the lines follow cells ~110 km across. */
  const runs = (km: number) => formatDistance(Math.round(km / 1000) * 1000, units)
  return (
    <section>
      <h4>Plates</h4>
      <p className="small">
        {a.plates.length} plates cover the planet. Plates with ocean floor sinking at a trench are
        pulled along by it, and those without one move more slowly; Earth’s average about{' '}
        {formatPlateSpeed(4, units)}.
      </p>
      <dl className="facts">
        <dt>Trenches, where ocean floor sinks</dt>
        <dd>
          {runs(a.boundaries.trenches)} (Earth: {runs(EARTH.trenchesKm)})
        </dd>
        <dt>Ridges and rifts, where plates part</dt>
        <dd>
          {runs(a.boundaries.ridges)} (Earth’s mid-ocean ridges: {runs(EARTH.ridgesKm)})
        </dd>
        <dt>Continents colliding</dt>
        <dd>{runs(a.boundaries.collisions)}</dd>
        <dt>Plates sliding past each other</dt>
        <dd>{runs(a.boundaries.transforms)}</dd>
      </dl>
      <ul className="places">
        {a.plates.map((p) => (
          <Item
            key={p.name}
            name={p.name}
            detail={`${percent(p.share)} of the surface, ${percent(p.continental)} of it continental crust, moving ${formatPlateSpeed(p.speedCmPerYear, units)}`}
            onPick={() => show(p, AREA_ZOOM)}
          />
        ))}
      </ul>
    </section>
  )
}

function ClimateFacts({ a, show, units }: { a: Almanac; show: Show; units: Units }) {
  const c = a.climate
  if (c.regime === 'runaway') {
    return (
      <section>
        <h4>Climate</h4>
        <p className="small">
          This close to its star the oceans boil away in a runaway greenhouse, as on Venus. This
          simple climate model can’t say how hot the surface gets, or where any rain falls; the seas
          above are the basins the water would fill.
        </p>
      </section>
    )
  }
  const extreme = (label: string, e: Extreme | undefined, value: (v: number) => string) =>
    e && (
      <Item
        key={label}
        name={`${label}: ${value(e.value)}`}
        detail={where(e)}
        onPick={() => show(e, SPOT_ZOOM)}
      />
    )
  const degrees = (v: number) => `${formatTemperature(v, units)} on average`
  const rain = (v: number) => `${formatPrecipitation(v, units)} a year`
  return (
    <section>
      <h4>Climate</h4>
      <p className="small">
        {c.regime === 'snowball' && 'Frozen over: a snowball world. '}
        On average {formatTemperature(c.meanTemperature, units, 1)}, with{' '}
        {formatPrecipitation(c.meanRain, units)} of rain and snow a year. Ice lies all year on{' '}
        {percent(c.landIce)} of the land and {percent(c.seaIce)} of the sea.
      </p>
      {a.landShare > 0 && (
        <table className="almanac-zones small">
          <caption className="muted">Share of the land in each climate (Köppen–Geiger)</caption>
          <thead>
            <tr>
              <th scope="col">Climate</th>
              <th scope="col">Here</th>
              <th scope="col">Earth</th>
            </tr>
          </thead>
          <tbody>
            {GROUPS.map(({ group, name }) => (
              <tr key={group}>
                <th scope="row">{name}</th>
                <td>{percent(c.zones[group])}</td>
                <td>{percent(EARTH.zones[group])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <ul className="places">
        {extreme('Warmest land', c.warmest, degrees)}
        {extreme('Coldest land', c.coldest, degrees)}
        {extreme('Wettest land', c.wettest, rain)}
        {extreme('Driest land', c.driest, rain)}
      </ul>
    </section>
  )
}

function RiversAndLakes({ a, show, units }: { a: Almanac; show: Show; units: Units }) {
  // With its water boiled away there are none to list.
  if (a.climate.regime === 'runaway' || a.landShare === 0) return null
  const { rivers, lakes, closed } = a.water
  if (a.climate.regime === 'snowball') {
    return (
      <section>
        <h4>Rivers and lakes</h4>
        <p className="small">The planet is frozen over, so no rivers run.</p>
      </section>
    )
  }
  return (
    <section>
      <h4>Rivers and lakes</h4>
      <p className="small">
        Rain the ground doesn’t give back to the air runs downhill. {percent(closed)} of the land
        never drains to the ocean: its rivers end in inland seas or salt lakes, or dry up (on Earth,
        about a fifth).
      </p>
      {rivers.length > 0 ? (
        <Places title="Biggest rivers, at their mouths">
          {rivers.map((r) => (
            <Item
              key={`${r.lat},${r.lon}`}
              name={`${formatFlow(r.flow, units)}, into ${r.water ? `the ${r.water}` : 'a gulf too small to name'}${r.inland ? ', an inland sea' : ''}`}
              detail={`Drains ${formatArea(r.basinKm2, units)}${r.land ? ` of ${r.land}` : ''}`}
              onPick={() => show(r, SPOT_ZOOM)}
            />
          ))}
        </Places>
      ) : (
        <p className="small">No river is big enough to draw on the map.</p>
      )}
      {lakes.length > 0 ? (
        <Places title="Biggest lakes">
          {lakes.map((l) => (
            <Item
              key={`${l.lat},${l.lon}`}
              name={`${l.salt ? 'Salt' : 'Freshwater'} lake, ${formatArea(l.areaKm2, units)}`}
              detail={where(l)}
              onPick={() => show(l, SPOT_ZOOM)}
            />
          ))}
        </Places>
      ) : (
        <p className="small">No lakes big enough for the map’s cells.</p>
      )}
    </section>
  )
}

/** Facts about the whole world: picking a place in them shows it on the map. */
export function AlmanacPanel({
  params,
  query,
  onShow,
  onClose,
}: {
  params: WorldParams
  query: QueryResult<Almanac>
  onShow: Show
  onClose: () => void
}) {
  const units = useAppStore((s) => s.units)
  // Not asked for until there is a finished world to describe.
  const waiting = !query.loading && query.data === undefined && query.error === undefined
  return (
    <aside className="world-about panel" aria-label={`Almanac of ${params.seed}`}>
      <header>
        <h3>Almanac of {params.seed}</h3>
        <button className="icon-button" aria-label="Close" onClick={onClose}>
          <CloseIcon />
        </button>
      </header>
      <p className="muted small">
        {waiting
          ? `The almanac is written once ${params.seed} has formed.`
          : 'Pick a place to see it on the map.'}
      </p>
      <QueryStatus query={query} empty={null}>
        {(a) => (
          <>
            <PlanetFacts a={a} params={params} units={units} />
            <LandAndSea a={a} show={onShow} units={units} />
            <Heights a={a} show={onShow} units={units} />
            <Plates a={a} show={onShow} units={units} />
            <ClimateFacts a={a} show={onShow} units={units} />
            <RiversAndLakes a={a} show={onShow} units={units} />
          </>
        )}
      </QueryStatus>
    </aside>
  )
}
