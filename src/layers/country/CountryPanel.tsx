import { QueryStatus } from '../../components/ui'
import { LineChart } from '../../components/charts/LineChart'
import {
  andList,
  countryFacts,
  currenciesText,
  flagEmoji,
  formatPopulation,
  languagesText,
  indicatorSeries,
  valueAt,
  type CountryFacts,
  type Point,
} from '../../data/culture'
import { coordKey } from '../../lib/geo'
import { AREA_SEARCH_KM, reverseGeocodeDetails, type PlaceDetails } from '../../lib/geocode'
import { formatDistance, type Units } from '../../lib/units'
import { useQuery } from '../../lib/useQuery'
import { useAppStore } from '../../state/store'
import { formatCalendarYear, withinDaysOfNow } from '../../time/time'
import type { PanelProps } from '../types'

const list = (xs: string[]) => xs.join(', ')
const COMPACT = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })

/** Why no country is shown: nothing mapped within reach, or places on both sides of a border. */
function noCountry(g: PlaceDetails, units: Units): string {
  if (g.borderOf) {
    return `Near the border of ${andList(g.borderOf)}, too far from any mapped place to tell which side.`
  }
  return `No country found within ${formatDistance(AREA_SEARCH_KM, units)}.`
}

export function CountryPanel({ place, year }: PanelProps) {
  const units = useAppStore((s) => s.units)
  // Same cached request the place name uses: no extra network cost.
  const geo = useQuery(`rev:${coordKey(place, 3)}`, () =>
    reverseGeocodeDetails(place.lat, place.lon),
  )
  return (
    <QueryStatus query={geo} isEmpty={(g) => !g.countryCode} empty={(g) => noCountry(g, units)}>
      {(g) => <Country iso={g.countryCode!} year={year} />}
    </QueryStatus>
  )
}

function Country({ iso, year }: { iso: string; year: number }) {
  const facts = useQuery(`country:${iso}`, () => countryFacts(iso))
  const population = useQuery(`wb:${iso}:population`, () => indicatorSeries(iso, 'population'))
  const life = useQuery(`wb:${iso}:life`, () => indicatorSeries(iso, 'lifeExpectancy'))
  const gdp = useQuery(`wb:${iso}:gdp`, () => indicatorSeries(iso, 'gdpPerCapita'))
  // Shown with population; a failure says so instead of quietly leaving the figure out.
  const failed = [
    { what: 'life expectancy', query: life },
    { what: 'GDP', query: gdp },
  ].filter((f) => f.query.error !== undefined)

  return (
    <>
      <QueryStatus query={facts} isEmpty={(f) => f === null} empty="">
        {(f) => (
          <>
            {/* At another time the capital, currency or country itself may have been another. */}
            {!withinDaysOfNow(year, 365) && <h4>Today</h4>}
            <Facts iso={iso} f={f!} />
          </>
        )}
      </QueryStatus>
      <QueryStatus
        query={population}
        isEmpty={(s) => s.length === 0}
        empty="No World Bank population data for this country."
      >
        {(series) => <Indicators year={year} population={series} life={life.data} gdp={gdp.data} />}
      </QueryStatus>
      {failed.length > 0 && (
        <p className="muted small" role="alert">
          Couldn't load {failed.map((f) => f.what).join(' or ')} right now.{' '}
          <button className="link-button" onClick={() => failed.forEach((f) => f.query.retry?.())}>
            Try again
          </button>
        </p>
      )}
    </>
  )
}

function Facts({ iso, f }: { iso: string; f: CountryFacts }) {
  const languages = languagesText(f)
  const currencies = currenciesText(f)
  const currencyCount = f.currencies.length + (f.regionalCurrencies?.length ?? 0)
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
      {languages && (
        <>
          <dt>Languages</dt>
          <dd>
            {languages}
            <span className="muted small"> · official or recognized (Wikidata)</span>
          </dd>
        </>
      )}
      {currencies && (
        <>
          <dt>{currencyCount > 1 ? 'Currencies' : 'Currency'}</dt>
          <dd>{currencies}</dd>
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
