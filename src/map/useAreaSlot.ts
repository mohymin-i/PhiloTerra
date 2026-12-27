import { useEffect, useState } from 'react'
import type { Map as MlMap } from 'maplibre-gl'
import { areaLayerSlot } from './baseLayers'

/** `areaLayerSlot`, kept up to date as overlays come and go. `own` must stay the same array. */
export function useAreaSlot(map: MlMap, own: readonly string[]): string | undefined {
  const [slot, setSlot] = useState(() => areaLayerSlot(map, own))
  useEffect(() => {
    const update = () => setSlot(areaLayerSlot(map, own))
    map.on('styledata', update)
    return () => {
      map.off('styledata', update)
    }
  }, [map, own])
  return slot
}
