import {
  DATED_COLOR,
  loadEarlySites,
  SPECIES,
  speciesAt,
  TOOLS_COLOR,
  yearsBefore1950,
} from '../data/prehistory'
import { FARMING_COLOR, FARMING_FROM } from '../data/farming'
import { useQuery } from '../lib/useQuery'
import { useAppStore } from '../state/store'

/**
 * Under the pre-history slider: whose fossils are known from its time, in
 * their colours on the map, then the map's other dots. A failure to load is
 * reported by the map layer, which shares the request.
 */
export function SpeciesKey({ year }: { year: number }) {
  const on = useAppStore((s) => s.activeLayers.includes('prehistory'))
  const { data } = useQuery(on ? 'prehistory:sites' : null, loadEarlySites)
  if (!on) return null
  const bp = yearsBefore1950(year)
  return (
    <ul className="species-key small" aria-label="Known from this time">
      {data &&
        speciesAt(data, bp).map((s) => (
          <li key={s}>
            <span className="species-dot" style={{ background: SPECIES[s].color }} />
            {SPECIES[s].name}
          </li>
        ))}
      <li className="muted">
        <span className="species-dot" style={{ background: TOOLS_COLOR }} />
        Stone tools
      </li>
      {bp <= 50_000 && (
        <li className="muted">
          <span className="species-dot" style={{ background: DATED_COLOR }} />
          Radiocarbon dates
        </li>
      )}
      {year >= FARMING_FROM && (
        <li className="muted">
          <span className="species-dot" style={{ background: FARMING_COLOR }} />
          Farming (western Eurasia only)
        </li>
      )}
    </ul>
  )
}
