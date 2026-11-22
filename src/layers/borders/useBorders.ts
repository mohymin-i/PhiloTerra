import { loadBorders, snapshotFor } from '../../data/borders'
import { useQuery } from '../../lib/useQuery'

/** The borders snapshot for a year (shared by the map layer and the panel). */
export function useBorders(year: number) {
  const snapshot = snapshotFor(year)
  const query = useQuery(snapshot ? `borders:${snapshot}` : null, () => loadBorders(snapshot!))
  return { snapshot, ...query }
}
