import { useEffect } from 'react'
import { useBanner } from '../explore/banner'
import { useLastDefined } from '../lib/useLastDefined'
import { usePresence } from '../lib/usePresence'
import { StatusSlot } from './ui'

/** Says for a while what the view jumped to, in the map's stack of notices, whose others wait for it. */
export function JumpBanner() {
  const { banner, clear } = useBanner()
  const shown = useLastDefined(banner ?? undefined)
  const { ref, present, closing } = usePresence<HTMLDivElement>(banner !== null)

  useEffect(() => {
    if (!banner) return
    // Long enough to read, and for the map to arrive.
    const t = setTimeout(clear, banner.blurb ? 15_000 : 5000)
    return () => clearTimeout(t)
  }, [banner, clear])

  return (
    <StatusSlot>
      {present && shown && (
        <div className="map-status jump-banner panel" ref={ref} data-closing={closing || undefined}>
          {shown.blurb ? (
            <>
              <strong>{shown.title}</strong>
              <div>{shown.blurb}</div>
            </>
          ) : (
            shown.title
          )}
        </div>
      )}
    </StatusSlot>
  )
}
