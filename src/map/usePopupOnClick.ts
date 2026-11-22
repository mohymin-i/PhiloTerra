import { useEffect } from 'react'
import { Popup, type Map as MlMap, type MapLayerMouseEvent } from 'maplibre-gl'

export interface PopupContent {
  title: string
  detail?: string
  url?: string
}

/**
 * Opens a small popup when a feature of `layerId` is clicked. The layer id
 * should start with INTERACTIVE_PREFIX so the click doesn't also move the
 * selected place. Content is built with DOM text nodes (never innerHTML),
 * because feature properties come from third-party data.
 */
export function usePopupOnClick(
  map: MlMap,
  layerId: string,
  content: (properties: Record<string, unknown>) => PopupContent,
) {
  useEffect(() => {
    const onClick = (e: MapLayerMouseEvent) => {
      const f = e.features?.[0]
      if (!f || f.geometry.type !== 'Point') return
      const c = content(f.properties as Record<string, unknown>)
      const root = document.createElement('div')
      const title = document.createElement(c.url ? 'a' : 'strong')
      title.textContent = c.title
      if (c.url && title instanceof HTMLAnchorElement) {
        title.href = c.url
        title.target = '_blank'
        title.rel = 'noopener noreferrer'
      }
      root.append(title)
      if (c.detail) {
        const d = document.createElement('div')
        d.className = 'muted small'
        d.textContent = c.detail
        root.append(d)
      }
      new Popup({ offset: 8 })
        .setLngLat(f.geometry.coordinates as [number, number])
        .setDOMContent(root)
        .addTo(map)
    }
    map.on('click', layerId, onClick)
    return () => {
      map.off('click', layerId, onClick)
    }
    // `content` is a pure formatter; re-binding on every render isn't needed.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [map, layerId])
}
