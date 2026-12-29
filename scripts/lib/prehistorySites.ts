/**
 * What the sources of public/data/prehistory/ call things, and what they
 * leave out or date wrongly. Ages are years before 1950.
 */

/** Which human (or earlier relative) a fossil belongs to: the map's colours go by it. */
export type Species =
  | 'sapiens'
  | 'neanderthal'
  | 'denisovan'
  | 'heidelbergensis'
  | 'erectus'
  | 'antecessor'
  | 'naledi'
  | 'floresiensis'
  | 'luzonensis'
  | 'habilis'
  | 'paranthropus'
  | 'australopithecus'

/**
 * The time each is known from, as widely as the literature puts it. ROAD
 * records what each publication said, old ones and slips included (a
 * "Homo sapiens" 2.5 million years old): a fossil dated wholly outside
 * its species' time, or too loosely to say, is left out.
 */
export const KNOWN_FROM: Record<Species, [oldest: number, youngest: number]> = {
  sapiens: [320_000, 0],
  neanderthal: [450_000, 38_000],
  denisovan: [250_000, 25_000],
  heidelbergensis: [800_000, 200_000],
  erectus: [2_050_000, 100_000],
  antecessor: [1_300_000, 750_000],
  naledi: [414_000, 236_000],
  floresiensis: [700_000, 50_000],
  luzonensis: [134_000, 50_000],
  habilis: [2_800_000, 1_400_000],
  paranthropus: [2_900_000, 900_000],
  australopithecus: [4_200_000, 1_900_000],
}

/** ROAD's genus and species, by what they are counted as today; null: not told apart, or not human. */
export function speciesOf(genus: string, species: string): Species | null {
  if (
    !/^(cf\. )?(Homo|Pithecanthropus|Australopithecus|Paranthropus|Plesianthropus)$/.test(genus)
  ) {
    return null
  }
  const s = species.replace(/^(cf\.|aff\.|t\.|sp\. aff\.) /, '')
  if (/ or |\/|offspring/.test(s)) return null
  if (genus === 'Pithecanthropus') return 'erectus'
  if (/neandert?h?al/.test(s)) return 'neanderthal'
  if (/rhodesiensis|heidelbergensis|steinheimensis/.test(s)) return 'heidelbergensis'
  if (/^sapiens( sapiens)?$/.test(s)) return 'sapiens'
  if (s.includes('denisova')) return 'denisovan'
  if (/^(erectus|ergaster|soloensis|modjokertensis|palaeojavanicus)$/.test(s)) return 'erectus'
  if (/^(habilis|rudolfensis|gautengensis)$/.test(s)) return 'habilis'
  if (/^(boisei|robustus|robustus crassidens|crassidens|aethiopicus)$/.test(s)) {
    return 'paranthropus'
  }
  if (/^(afarensis|africanus|anamensis|sediba|transvaalensis)$/.test(s)) return 'australopithecus'
  if (s === 'antecessor' || s === 'naledi' || s === 'floresiensis' || s === 'luzonensis') return s
  return null
}

/** A site's name without ROAD's notation: "La Ferrassie_Grand Abri", "Gona Generic". */
export const siteName = (id: string) =>
  id
    .replace(/ Generic$/, '')
    .replace(/\b([ld])_(?=\p{L})/giu, '$1’')
    .replace(/ ?_ ?/g, ', ')

const AGES: Record<string, string> = {
  ESA: 'Early Stone Age',
  MSA: 'Middle Stone Age',
  LSA: 'Later Stone Age',
  ELSA: 'Early Later Stone Age',
}

/**
 * A tool culture's name written out ("MSA/ Later MSA" → "Later Middle Stone
 * Age"), or "Stone tools" where ROAD gives only a time or place; null for
 * finds of later ages, which are history's.
 */
export function cultureName(technocomplex: string): string | null {
  const own = technocomplex.replace(/^(EUP|ESA|MSA|LSA|LP|MP|UP|EP|NP)\/ /, '')
  if (/Iron Age|Bronze Age|Chalcolithic|Historic|Holocene/.test(own)) return null
  if (!own || /Pleistocene/.test(own)) return 'Stone tools'
  if (/Lincombian/.test(own)) return 'Lincombian-Ranisian-Jerzmanowician'
  if (own === 'MSA/LSA') return 'Middle to Later Stone Age'
  if (own === 'ESA/MSA') return 'Early to Middle Stone Age'
  if (own === 'LP/MP Transition') return 'Lower to Middle Paleolithic'
  if (own === 'MP/UP Transition/Bohunician') return 'Bohunician'
  return own
    .replace(/ +- (Eurasia|Europe|Levant|Africa|Asia|(E|S|SE|SW|Central) Asia)$/, '')
    .replace(/\b(ELSA|ESA|MSA|LSA)\b/g, (m) => AGES[m])
    .trim()
}

/** Finds redated since ROAD's entry was made: they take the place of what it says. */
export const REDATED: { site: string; species: Species; from: number; to: number; doi: string }[] =
  [
    // Dirks et al. 2017: the sediments holding every Homo naledi fossil, between 414,000 and
    // 236,000 years old. ROAD has 1.8 million to 437,000, from before they were dated.
    {
      site: 'Rising Star Cave',
      species: 'naledi',
      from: 414_000,
      to: 236_000,
      doi: '10.7554/eLife.24231',
    },
  ]

/**
 * Early sites where ROAD doesn't reach (it covers Africa and Eurasia): the
 * Americas and Australia with New Guinea. Each age is the one its paper
 * argues for; `debated` marks those other researchers question.
 */
export const EARLY_SITES: {
  name: string
  lat: number
  lon: number
  from: number
  to: number
  what: string
  doi: string
  debated?: true
}[] = [
  // Australia and New Guinea
  { name: 'Madjedbebe', lat: -12.5, lon: 132.88, from: 65_000, to: 52_700, what: 'Ground axes, ochre and stone tools', doi: '10.1038/nature22968', debated: true },
  { name: 'Lake Mungo', lat: -33.72, lon: 143.05, from: 50_000, to: 38_000, what: 'Stone tools, then burials', doi: '10.1038/nature01383' },
  { name: 'Ivane Valley', lat: -8.4, lon: 147.2, from: 49_000, to: 44_000, what: 'Stone tools, and yams and nuts eaten', doi: '10.1126/science.1193130' },
  { name: 'Warratyi', lat: -30.5, lon: 138.9, from: 49_000, to: 46_000, what: 'Rock shelter with stone tools and ochre', doi: '10.1038/nature20125' },
  { name: 'Devil’s Lair', lat: -34.07, lon: 115.07, from: 50_000, to: 46_000, what: 'Cave with stone tools', doi: '10.1006/qres.2000.2195' },
  // The Americas
  { name: 'White Sands', lat: 32.78, lon: -106.3, from: 23_000, to: 21_000, what: 'Human footprints', doi: '10.1126/science.abg7586', debated: true },
  { name: 'Cooper’s Ferry', lat: 45.89, lon: -116.35, from: 16_560, to: 15_280, what: 'Stemmed points and hearths', doi: '10.1126/science.aax9830', debated: true },
  { name: 'Debra L. Friedkin', lat: 30.89, lon: -97.71, from: 15_500, to: 13_200, what: 'Stone tools beneath a Clovis layer', doi: '10.1126/science.1201855' },
  { name: 'Page-Ladson', lat: 30.16, lon: -83.96, from: 14_600, to: 14_500, what: 'Stone tools beside a butchered mastodon', doi: '10.1126/sciadv.1600375' },
  { name: 'Paisley Caves', lat: 42.76, lon: -120.55, from: 14_500, to: 12_700, what: 'Human coprolites and stemmed points', doi: '10.1126/science.1218443' },
  // Surovell et al. 2026 (Science) date the ground under it to the middle Holocene; its excavators disagree.
  { name: 'Monte Verde', lat: -41.5, lon: -73.2, from: 14_220, to: 13_980, what: 'Camp with hearths, seaweed and wooden stakes', doi: '10.1126/science.1156533', debated: true },
  { name: 'Arroyo Seco 2', lat: -38.36, lon: -60.24, from: 14_060, to: 13_070, what: 'Stone tools and hunted megafauna', doi: '10.1371/journal.pone.0162870' },
  { name: 'Anzick', lat: 46.0, lon: -110.66, from: 12_700, to: 12_550, what: 'Burial of a Clovis child', doi: '10.1038/nature13025' },
] // prettier-ignore

/**
 * Radiocarbon dates from the Americas count from here on. The database holds
 * thousands of older ones, but they are natural finds (mammoths, bears,
 * driftwood) and disputed sites; the accepted early sites are in EARLY_SITES.
 */
export const AMERICAS_FROM = 13_500

/** Materials that date an animal, a lake bed or a bog rather than people being there. */
export const NOT_PEOPLE =
  /coelodonta|mammo?u?th|mammuthus|mastodon|bison|equus|horse|cheval|rangifer|caribou|muskox|rhino|megaloceros|ovibos|panthera|ursus|\bbear\b|whale|baleine|walrus|saiga|\blion\b|wolf|camel|moose|\belk\b|seal bone|feces|peat|tourbe|soil|sediment|s[ée]diment|gyttja|humus|carbonate|tufa|varnish/i

/** Unless the note says people worked it. */
export const WORKED = /human|artifact|artefact|worked|modified|tool|cut ?mark/i
