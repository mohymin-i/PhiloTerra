import { QueryStatus } from '../../components/ui'
import { LineChart } from '../../components/charts/LineChart'
import {
  countryFacts,
  flagEmoji,
  formatPopulation,
  indicatorSeries,
  valueAt,
  type CountryFacts,
  type Point,
} from '../../data/culture'
import { reverseGeocodeDetails } from '../../lib/geocode'
import { useQuery } from '../../lib/useQuery'
import { formatCalendarYear } from '../../time/time'
import type { PanelProps } from '../types'

const list = (xs: string[]) => xs.join(', ')
const COMPACT = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })

export function CountryPanel({ place, year }: PanelProps) {
  // Same cached request the place name uses: no extra network cost.
  const geo = useQuery(`rev:${place.lat.toFixed(3)},${place.lon.toFixed(3)}`, () =>
    reverseGeocodeDetails(place.lat, place.lon),
  )
  const iso = geo.data?.countryCode ?? null

  return (
    <QueryStatus query={geo} isEmpty={(g) => !g.countryCode} empty="Not inside a country.">
      {() => <Country iso={iso!} year={year} />}
    </QueryStatus>
  )
}

function Country({ iso, year }: { iso: string; year: number }) {
  const facts = useQuery(`country:${iso}`, () => countryFacts(iso))
  const population = useQuery(`wb:${iso}:population`, () => indicatorSeries(iso, 'population'))
  const life = useQuery(`wb:${iso}:life`, () => indicatorSeries(iso, 'lifeExpectancy'))
  const gdp = useQuery(`wb:${iso}:gdp`, () => indicatorSeries(iso, 'gdpPerCapita'))

  return (
    <>
      <QueryStatus query={facts} isEmpty={(f) => f === null} empty="">
        {(f) => <Facts iso={iso} f={f!} />}
      </QueryStatus>
      <QueryStatus
        query={population}
        isEmpty={(s) => s.length === 0}
        empty="No World Bank population data for this country."
      >
        {(series) => <Indicators year={year} population={series} life={life.data} gdp={gdp.data} />}
      </QueryStatus>
    </>
  )
}

function Facts({ iso, f }: { iso: string; f: CountryFacts }) {
  return (
    <dl className="facts">
      <dt>Country</dt>
      <dd>
        <span aria-hidden="true">{flagEmoji(iso)}</span> {f.name}
      </dd>
      {f.capitals.length > 0 && (
        <>
          <dt>{f.capitals.length > 1 ? 'Capitals' : 'Capital'}</dt>
          <dd>{list(f.capitals)}</dd>
        </>
      )}
      {f.languages.length > 0 && (
        <>
          <dt>Languages</dt>
          <dd>
            {list(f.languages)}
            <span className="muted small"> · official or recognized (Wikidata)</span>
          </dd>
        </>
      )}
      {f.currencies.length > 0 && (
        <>
          <dt>Currency</dt>
          <dd>{f.currencies.map((c) => `${c.name} (${c.code})`).join(', ')}</dd>
        </>
      )}
    </dl>
  )
}

function Indicators({
  year,
  population,
  life,
  gdp,
}: {
  year: number
  population: Point[]
  life?: Point[]
  gdp?: Point[]
}) {
  const first = population[0].year
  const before = Math.floor(year) < first
  // Before 1960 there is no World Bank data: show the earliest figures instead.
  const at = (s?: Point[]) => (s ? (before ? s[0] : valueAt(s, year)) : null)
  const pop = at(population)
  const le = at(life)
  const g = at(gdp)

  return (
    <>
      <h4>
        {before
          ? `In ${first} (World Bank data starts then)`
          : `In ${pop ? pop.year : formatCalendarYear(year)}`}
      </h4>
      <dl className="facts">
        {pop && (
          <>
            <dt>Population</dt>
            <dd>{formatPopulation(pop.value)}</dd>
          </>
        )}
        {le && (
          <>
            <dt>Life expectancy</dt>
            <dd>{le.value.toFixed(1)} years</dd>
          </>
        )}
        {g && (
          <>
            <dt>GDP per person</dt>
            <dd>
              ${Math.round(g.value).toLocaleString()}
              <span className="muted small"> · current US$ of {g.year}</span>
            </dd>
          </>
        )}
      </dl>
      <LineChart
        label={`Population from ${first} to ${population.at(-1)!.year}`}
        x={population.map((p) => p.year)}
        series={[
          { name: 'Population', color: 'var(--series-1)', values: population.map((p) => p.value) },
        ]}
        formatX={(v) => String(v)}
        formatY={(v) => COMPACT.format(v)}
        markX={Math.floor(year)}
        height={130}
      />
      <p className="muted small">Indicators: World Bank Open Data.</p>
    </>
  )
}
