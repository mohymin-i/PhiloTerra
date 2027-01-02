import { useEffect, useEffectEvent } from 'react'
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
 * because feature properties come from third-party data. `onOpen` gets each
 * popup, to close it or to hear when it closes.
 */
export function usePopupOnClick(
  map: MlMap,
  layerId: string,
  content: (properties: Record<string, unknown>) => PopupContent,
  onOpen?: (popup: Popup) => void,
) {
  // The latest `content`, so a popup opened after a units change uses the new units.
  const contentOf = useEffectEvent((properties: Record<string, unknown>) => content(properties))
  const opened = useEffectEvent((popup: Popup) => onOpen?.(popup))
  useEffect(() => {
    const onClick = (e: MapLayerMouseEvent) => {
      const f = e.features?.[0]
      if (!f) return
      const c = contentOf(f.properties as Record<string, unknown>)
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
      const popup = new Popup({ offset: 8 })
        // At a point feature, or where a line's label was clicked.
        .setLngLat(
          f.geometry.type === 'Point' ? (f.geometry.coordinates as [number, number]) : e.lngLat,
        )
        .setDOMContent(root)
        .addTo(map)
      opened(popup)
    }
    map.on('click', layerId, onClick)
    return () => {
      map.off('click', layerId, onClick)
    }
  }, [map, layerId])
}
