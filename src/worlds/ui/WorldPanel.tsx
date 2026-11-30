import { QueryStatus } from '../../components/ui'
import { compass, formatLatitude, formatLongitude } from '../../lib/geo'
import type { QueryResult } from '../../lib/useQuery'
import { formatDistance, formatHeight, formatPlateSpeed, type Units } from '../../lib/units'
import { useAppStore } from '../../state/store'
import type { BoundaryName, Probe } from '../probe'
import { CONTINENTAL_KM } from '../tectonics'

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

function Facts({ p }: { p: Probe }) {
  const units = useAppStore((s) => s.units)
  return (
    <>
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
    </>
  )
}

/** What's at the tapped spot: its height, its crust and its plate. */
export function WorldPanel({
  lat,
  lon,
  query,
  onClose,
}: {
  lat: number
  lon: number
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
        {(p) => <Facts p={p} />}
      </QueryStatus>
    </aside>
  )
}
