import { describe, expect, it } from 'vitest'
import { parseYearInput } from '../time/time'
import { BORDER_FACTS } from './borderFacts'
import { data, fs } from '../worlds/testData'
import { borderAt, borderFile, periodFor, readBorderFile, type BorderTopology } from './borders'

const files = new Map<string, ReturnType<typeof readBorderFile>>()

/** The borders shipped for a year, as the app reads them. */
function bordersOf(year: number) {
  const period = periodFor(year)
  if (period === null) throw new Error(`No borders for ${year}`)
  const name = borderFile(period)
  let read = files.get(name)
  if (!read) {
    const text = new TextDecoder().decode(fs.readFileSync(data(`borders/${name}.json`)))
    read = readBorderFile(JSON.parse(text) as BorderTopology)
    files.set(name, read)
  }
  return read(period)
}

describe('the historical borders shipped', () => {
  it('say who held a place when', { timeout: 120_000 }, () => {
    const wrong: string[] = []
    for (const line of BORDER_FACTS.trim().split('\n')) {
      const place = /^(.+?) (-?[\d.]+) (-?[\d.]+): (.+)$/.exec(line)
      if (!place) throw new Error(`Not a place with facts: ${line}`)
      for (const fact of place[4].split('; ')) {
        const [, when, polity] = /^(\d+ BCE|[\d-]+) (.+)$/.exec(fact)!
        const found = borderAt(bordersOf(parseYearInput(when)!), Number(place[2]), Number(place[3]))
        const name = found?.properties.NAME ?? 'no one'
        if (name !== polity) wrong.push(`${place[1]}, ${when}: ${name}, not ${polity}`)
      }
    }
    expect(wrong).toEqual([])
  })
})
