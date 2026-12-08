/**
 * The geologic periods, from the International Chronostratigraphic Chart
 * (ICS, v2024/12, which brought the ages into line with the Geologic Time
 * Scale 2020): their ages, the colours the chart gives them (the
 * Commission for the Geological Map of the World's standard), and one line
 * on what was happening.
 */
export interface Period {
  name: string
  /** Its start and end, Ma. */
  start: number
  end: number
  /** Shorter labels, for when the name doesn't fit: an abbreviation, then the
   * letter symbol of geological maps (Cm and Tr standing in for the Cambrian's
   * and Triassic's barred letters). */
  short: string
  symbol: string
  color: string
  note: string
}

export const PERIODS: Period[] = [
  { name: 'Quaternary', short: 'Quat', symbol: 'Q', end: 0, start: 2.58, color: '#f9f97f', note: 'Ice ages come and go, and humans spread across the world.' },
  { name: 'Neogene', short: 'Neo', symbol: 'N', end: 2.58, start: 23.04, color: '#ffe619', note: 'Grasslands spread and the first hominins appear in Africa.' },
  { name: 'Paleogene', short: 'Pal', symbol: 'Pg', end: 23.04, start: 66, color: '#fd9a52', note: 'Mammals diversify after the dinosaurs, and India meets Asia.' },
  { name: 'Cretaceous', short: 'Cret', symbol: 'K', end: 66, start: 143.1, color: '#7fc64e', note: 'Flowering plants appear, and the period ends with the asteroid impact.' },
  { name: 'Jurassic', short: 'Jur', symbol: 'J', end: 143.1, start: 201.4, color: '#34b2c9', note: 'Pangaea splits apart under giant dinosaurs and the first birds.' },
  { name: 'Triassic', short: 'Tri', symbol: 'Tr', end: 201.4, start: 251.9, color: '#812b92', note: 'Life recovers from the great extinction, and the first dinosaurs appear.' },
  { name: 'Permian', short: 'Perm', symbol: 'P', end: 251.9, start: 298.9, color: '#f04028', note: 'Pangaea comes together, and the period ends in the largest extinction.' },
  { name: 'Carboniferous', short: 'Carb', symbol: 'C', end: 298.9, start: 358.86, color: '#67a599', note: 'Coal swamp forests spread, home to giant insects and the first reptiles.' },
  { name: 'Devonian', short: 'Dev', symbol: 'D', end: 358.86, start: 419.62, color: '#cb8c37', note: 'Fish flourish, and the first forests and four-legged animals appear.' },
  { name: 'Silurian', short: 'Sil', symbol: 'S', end: 419.62, start: 443.1, color: '#b3e1b6', note: 'Plants and arthropods begin to colonise land.' },
  { name: 'Ordovician', short: 'Ord', symbol: 'O', end: 443.1, start: 486.85, color: '#009270', note: 'Marine life diversifies and the first land plants appear.' },
  { name: 'Cambrian', short: 'Cam', symbol: 'Cm', end: 486.85, start: 538.8, color: '#7fa056', note: 'Most animal groups appear in the Cambrian explosion.' },
  { name: 'Ediacaran', short: 'Edi', symbol: 'E', end: 538.8, start: 635, color: '#fed96a', note: 'The first large, complex multicellular organisms appear.' },
] // prettier-ignore

export function periodAt(ma: number): Period | null {
  return PERIODS.find((p) => ma >= p.end && ma < p.start) ?? null
}
