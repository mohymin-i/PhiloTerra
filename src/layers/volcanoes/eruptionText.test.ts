import { describe, expect, it } from 'vitest'
import type { Volcano } from '../../data/earth'
import { eruptionText } from './eruptionText'

// Vesuvius, as the GVP dates some of its eruptions.
const vesuvius: Volcano = {
  id: 211020,
  name: 'Vesuvius',
  type: 'Stratovolcano',
  lastEruption: 1944,
  country: 'Italy',
  lat: 40.821,
  lon: 14.426,
  summary: null,
  eruptions: [
    { start: -2419, end: -2419, approximate: true },
    { start: 79, end: 79, approximate: false },
    { start: 1631, end: 1631, approximate: false },
    { start: 1875, end: 1906, approximate: false },
    { start: 1913, end: 1944, approximate: false },
  ],
}

describe('a volcano in the year shown', () => {
  it('says how it stood in the year shown', () => {
    expect(eruptionText(vesuvius, 79.6, false)).toBe('erupting in 79')
    expect(eruptionText(vesuvius, 1930, false)).toBe('erupting since 1913')
    expect(eruptionText(vesuvius, 1700, false)).toBe('last erupted 1631')
    expect(eruptionText(vesuvius, 1910, false)).toBe('last erupted 1906')
    expect(eruptionText(vesuvius, -2000, false)).toBe('last erupted c. 2420 BCE')
    expect(eruptionText(vesuvius, -3000, false)).toBe('no dated eruption before then')
    expect(eruptionText(vesuvius, 2026, true)).toBe('last known eruption 1944')
  })
})
