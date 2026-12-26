import { describe, expect, it } from 'vitest'
import { cultureName, EARLY_SITES, NOT_PEOPLE, siteName, speciesOf } from './prehistorySites.ts'

describe('early humans’ names', () => {
  it('count fossils under the species they are known as today', () => {
    expect(speciesOf('Homo', 'sapiens sapiens')).toBe('sapiens')
    expect(speciesOf('Homo', 't. neanderthalensis')).toBe('neanderthal')
    expect(speciesOf('Homo', 'sapiens neanderthalesis')).toBe('neanderthal')
    expect(speciesOf('Homo', 'sp. (denisova)')).toBe('denisovan')
    expect(speciesOf('Australopithecus', 'boisei')).toBe('paranthropus')
    expect(speciesOf('Plesianthropus', 'transvaalensis')).toBe('australopithecus')
    expect(speciesOf('Pithecanthropus', 'sp.')).toBe('erectus')
  })

  it('leave out the undecided and other apes', () => {
    expect(speciesOf('Homo', 'neanderthalensis or sapiens')).toBeNull()
    expect(speciesOf('Homo', 'sp. (Neanderthal/Denisovan offspring)')).toBeNull()
    expect(speciesOf('Homo', 'sp.')).toBeNull()
    expect(speciesOf('Pongo', 'sp.')).toBeNull()
  })

  it('tidy ROAD’s site names', () => {
    expect(siteName('La Ferrassie_Grand Abri')).toBe('La Ferrassie, Grand Abri')
    expect(siteName('Arcy-sur-Cure - Grotte de l_Hyène')).toBe('Arcy-sur-Cure - Grotte de l’Hyène')
    expect(siteName('Gona Generic')).toBe('Gona')
  })

  it('write tool cultures out', () => {
    expect(cultureName('UP/ Gravettian')).toBe('Gravettian')
    expect(cultureName('MP/ Mousterian - Eurasia')).toBe('Mousterian')
    expect(cultureName('MSA/ MSA 2b')).toBe('Middle Stone Age 2b')
    expect(cultureName('LSA/ ELSA')).toBe('Early Later Stone Age')
    expect(cultureName('UP/ Indian Microlithic  - S Asia')).toBe('Indian Microlithic')
    expect(cultureName('MP/UP Late Pleistocene - E Asia')).toBe('Stone tools')
    expect(cultureName('')).toBe('Stone tools')
    expect(cultureName('NP/ Iron Age')).toBeNull()
  })
})

it('dates of animals and sediments aren’t taken for people', () => {
  for (const m of [
    'mammoth bone collagen',
    'mammouth',
    'bone Coelodonta',
    'PEAT',
    'bulk sediment',
  ]) {
    expect(NOT_PEOPLE.test(m), m).toBe(true)
  }
  for (const m of ['charcoal', 'human bone', 'beard', 'hazel nutshell']) {
    expect(NOT_PEOPLE.test(m), m).toBe(false)
  }
})

it('early sites give a paper and a span that runs forwards', () => {
  for (const s of EARLY_SITES) {
    expect(s.doi).toMatch(/^10\.\d{4,}\//)
    expect(s.from).toBeGreaterThan(s.to)
  }
})
