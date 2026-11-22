import type { LayerDef } from '../types'
import { lazyNamed } from '../lazy'

/** astronomy-engine and proper motion stay reasonable within about ±10,000 years. */
export const skySupportsYear = (year: number) => year >= -10_000 && year <= 10_000

export const skyLayer: LayerDef = {
  id: 'sky',
  name: 'Night sky',
  category: 'Sky',
  description: 'Sun, Moon, planets and eclipses for the place and time, plus a planetarium.',
  supportsYear: skySupportsYear,
  Panel: lazyNamed(() => import('./SkyPanel'), 'SkyPanel'),
}
