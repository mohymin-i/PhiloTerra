import { Suspense, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  astroTimeForYear,
  formatSolarDate,
  formatSolarTime,
  localSolarDay,
  moonInfo,
  nextLocalSolarEclipse,
  nextLunarEclipse,
  sunEvents,
  tonight,
  visiblePlanets,
} from '../../sky/astro'
import { compass } from '../../lib/geo'
import type { PanelProps } from '../types'
import { BORTLE_LABELS, artificialLightFactor, bortleInYear } from '../../sky/skyglow'
import { QueryStatus, Toggle } from '../../components/ui'
import { useAppStore } from '../../state/store'
import { lazyNamed } from '../lazy'
import { useBortle } from './useBortle'

/** The planetarium (canvas, star catalog) loads only when opened. */
const SkyView = lazyNamed(() => import('./SkyView'), 'SkyView')

export function SkyPanel({ place, year }: PanelProps) {
  const [open, setOpen] = useState(false)
  const clock = useAppStore((s) => s.clock)
  const setClock = useAppStore((s) => s.setClock)
  const t = astroTimeForYear(year)
  const bortle = useBortle(place)
  const lightFactor = artificialLightFactor(year)

  // Everything below is per local day (sunrise, tonight's planets, next
  // eclipses), so only recompute when the day changes, not on every slider step.
  const day = t ? localSolarDay(t, place.lon) : null
  const info = useMemo(() => {
    if (!t) return null
    const p = { lat: place.lat, lon: place.lon }
    const night = tonight(p, t)
    return {
      sun: sunEvents(p, t),
      moon: moonInfo(p, t),
      night,
      planets: visiblePlanets(p, night),
      solar: nextLocalSolarEclipse(p, t),
      lunar: nextLunarEclipse(p, t),
    }
    // Keyed by local day (see above); `t` is derived from it.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [place.lat, place.lon, day])

  if (!t || !info) return <p className="muted small">The sky can't be shown for this date.</p>
  const { sun, moon, night, planets, solar, lunar } = info
  const time = (x: Parameters<typeof formatSolarTime>[0]) => formatSolarTime(x, place.lon, clock)
  const date = (x: NonNullable<typeof night>) => formatSolarDate(x, place.lon)

  return (
    <>
      <button className="primary" onClick={() => setOpen(true)}>
        Open planetarium
      </button>
      <dl className="facts">
        <dt>Sun</dt>
        <dd>
          {sun.polar === 'day' && 'Midnight sun: up all day'}
          {sun.polar === 'night' && 'Polar night: does not rise'}
          {!sun.polar && (
            <>
              rises {time(sun.sunrise)}, sets {time(sun.sunset)}
              <span className="muted small">
                {' '}
                · twilight {time(sun.civilDawn)}–{time(sun.civilDusk)}
              </span>
            </>
          )}
        </dd>
        <dt>Moon</dt>
        <dd>
          {moon.phaseName}, {Math.round(moon.illuminated * 100)}% lit
          <span className="muted small">
            {' '}
            · rises {time(moon.moonrise)}, sets {time(moon.moonset)}
          </span>
        </dd>
        <dt>Planets tonight</dt>
        <dd>
          {planets.length === 0
            ? 'None well placed'
            : planets
                .map((p) => `${p.name} (${compass(p.azimuth)}, ${Math.round(p.altitude)}°)`)
                .join(', ')}
          <span className="muted small"> · at {time(night)}</span>
        </dd>
        <dt>Sky darkness</dt>
        <dd>
          {lightFactor === 0 ? (
            'Naturally dark: before electric lighting'
          ) : (
            <QueryStatus query={bortle} empty="">
              {(today) => {
                // The class for the slider's year, matching the planetarium's star count.
                const then = bortleInYear(today, year)
                return (
                  <>
                    Bortle {then}, {BORTLE_LABELS[then - 1]}
                    <span className="muted small">
                      {' '}
                      · estimated from NASA 2016 night lights
                      {lightFactor < 1 && `, scaled back from Bortle ${today} for this year`}
                    </span>
                  </>
                )
              }}
            </QueryStatus>
          )}
        </dd>
        <dt>Next solar eclipse here</dt>
        <dd>
          {date(solar.peak)}: {solar.kind}
          {solar.obscuration !== undefined && `, ${Math.round(solar.obscuration * 100)}% covered`}
        </dd>
        <dt>Next lunar eclipse</dt>
        <dd>
          {date(lunar.peak)}: {lunar.kind}
          {lunar.visible ? ', visible here' : ', not visible here'}
        </dd>
      </dl>
      <Toggle
        label="Clock"
        value={clock}
        onChange={setClock}
        options={[
          { value: '24h', label: '24-hour' },
          { value: '12h', label: '12-hour' },
        ]}
      />
      <p className="muted small">
        Times are local solar time, which can differ from clock time by an hour or more. Dates are
        Gregorian, extended back before 1582.
      </p>
      {open &&
        createPortal(
          <Suspense
            fallback={
              <div className="sky-view" role="status">
                Loading planetarium…
              </div>
            }
          >
            <SkyView onClose={() => setOpen(false)} />
          </Suspense>,
          document.body,
        )}
    </>
  )
}
