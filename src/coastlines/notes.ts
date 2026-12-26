/**
 * What the map says on itself about coasts that were far from today's: names
 * for the lands and waters it draws, and warnings where the coast is known to
 * have been elsewhere but no open map shows where.
 */
import { formatHeight, type Units } from '../lib/units'
import { formatYear } from '../time/time'

export interface CoastNote {
  name: string
  /** Second line of the label. */
  label: string
  lat: number
  lon: number
  /** Years it is shown for (astronomical), `from` up to `to`. */
  from: number
  to: number
  detail: string
  url: string
  /** What the model draws at this spot in those years, if it does (checked by the tests). */
  drawn?: 'land' | 'sea'
}

const ago = (years: number) => 1950 - years
const wiki = (title: string) => `https://en.wikipedia.org/wiki/${title}`

const LAND = 'dry land then, sea now'
const RISING = 'sea then, land now'
const NOT_MAPPED = 'the coast was elsewhere: not mapped'

export const COAST_NOTES: CoastNote[] = [
  {
    name: 'Doggerland',
    label: LAND,
    lat: 54.8,
    lon: 2.5,
    from: ago(13_000),
    to: ago(9_000),
    drawn: 'land',
    detail:
      'Hunter-gatherers lived on this plain between Britain and Denmark. The rising sea had covered it by about 6000 BCE.',
    url: wiki('Doggerland'),
  },
  {
    name: 'Beringia',
    label: LAND,
    lat: 64.8,
    lon: -169.5,
    from: ago(26_000),
    to: ago(11_500),
    drawn: 'land',
    detail:
      'A land bridge joined Asia and North America until about 11,000 years ago. People reached the Americas along it or its coast.',
    url: wiki('Beringia'),
  },
  {
    name: 'Sundaland',
    label: LAND,
    lat: 3,
    lon: 107,
    from: ago(26_000),
    to: ago(15_000),
    drawn: 'land',
    detail: 'Sumatra, Java and Borneo were joined to mainland Asia.',
    url: wiki('Sundaland'),
  },
  {
    name: 'Sahul',
    label: LAND,
    lat: -10,
    lon: 142.2,
    from: ago(80_000),
    to: ago(9_500),
    drawn: 'land',
    detail:
      'Australia and New Guinea were one land until about 8,000 years ago. The first people to reach it still had to cross open sea from Asia.',
    url: wiki('Sahul'),
  },
  {
    name: 'Persian Gulf plain',
    label: LAND,
    lat: 27,
    lon: 51.3,
    from: ago(26_000),
    to: ago(15_000),
    drawn: 'land',
    detail: 'The floor of the Gulf was a river plain, flooded as the ice sheets melted.',
    url: wiki('Persian_Gulf'),
  },
  {
    name: 'Black Sea',
    label: 'a lake then: its shore is uncertain',
    lat: 43.3,
    lon: 34,
    from: ago(26_000),
    to: ago(9_000),
    detail:
      'With the ocean below the Bosporus, this was a lake with a level of its own, which researchers still dispute. The map draws it as low as the ocean.',
    url: wiki('Black_Sea_deluge_hypothesis'),
  },
  {
    name: 'Gulf of Bothnia',
    label: RISING,
    lat: 63.85,
    lon: 20.0,
    from: ago(9_500),
    to: ago(7_500),
    drawn: 'sea',
    detail:
      'The ice sheet had pressed the ground down by hundreds of metres. It is still rising, by up to 9 mm a year, so the old shores lie far inland.',
    url: wiki('Post-glacial_rebound'),
  },
  {
    name: 'Stockholm’s islands',
    label: RISING,
    lat: 59.45,
    lon: 18.0,
    from: ago(7_500),
    to: ago(4_000),
    drawn: 'sea',
    detail:
      'The ground here is still rising after the ice age, so the sea reached far inland, among many more islands.',
    url: wiki('Post-glacial_rebound'),
  },
  {
    name: 'Hudson Bay',
    label: RISING,
    lat: 57,
    lon: -92.5,
    from: ago(6_500),
    to: ago(2_000),
    drawn: 'sea',
    detail:
      'The ground is still rising after the ice age, by about a centimetre a year, so the bay’s shore lay far inland.',
    url: wiki('Post-glacial_rebound'),
  },
  {
    name: 'Mesopotamia',
    label: NOT_MAPPED,
    lat: 30.7,
    lon: 47.2,
    from: ago(8_000),
    to: 1500,
    detail:
      'The Persian Gulf reached some 200 km further inland around 4000 BCE, close to Ur and Eridu, before the rivers filled it in. The map draws only the smaller gulf of late antiquity, up to 640 CE, so earlier shores lay further north-west than shown.',
    url: wiki('Tigris–Euphrates_river_system'),
  },
  {
    name: 'Nile Delta',
    label: NOT_MAPPED,
    lat: 31.35,
    lon: 31.1,
    from: ago(8_000),
    to: 1000,
    detail:
      'The delta’s coast, lagoons and river mouths have moved many times, and harbours such as Thonis-Heracleion have sunk beneath the sea.',
    url: wiki('Nile_Delta'),
  },
  {
    name: 'Yellow River delta',
    label: NOT_MAPPED,
    lat: 38.3,
    lon: 117.3,
    from: ago(8_000),
    to: 1855,
    detail:
      'The river’s mud has pushed this coast tens of kilometres out to sea, and its mouth has moved between here and the Yellow Sea, south of Shandong, where it lay from the 12th century until 1855.',
    url: wiki('Yellow_River'),
  },
  {
    name: 'Yangtze Delta',
    label: NOT_MAPPED,
    lat: 31.6,
    lon: 121.3,
    from: ago(8_000),
    to: 1500,
    detail:
      'Much of the ground Shanghai stands on is river mud laid down in the last few thousand years, so the coast lay further west.',
    url: wiki('Yangtze_Delta'),
  },
  {
    name: 'Ganges Delta',
    label: NOT_MAPPED,
    lat: 22.2,
    lon: 90.3,
    from: ago(8_000),
    to: 1700,
    detail: 'The rivers have built this coast out into the Bay of Bengal and moved their mouths.',
    url: wiki('Ganges_Delta'),
  },
  {
    name: 'Indus Delta',
    label: NOT_MAPPED,
    lat: 24.3,
    lon: 67.8,
    from: ago(8_000),
    to: 1700,
    detail:
      'The delta has grown out to sea: in Alexander’s time, 325 BCE, the coast lay further inland.',
    url: wiki('Indus_River_Delta'),
  },
  {
    name: 'Mississippi Delta',
    label: NOT_MAPPED,
    lat: 29.4,
    lon: -89.9,
    from: ago(8_000),
    to: 1800,
    detail:
      'The river has built one lobe of land after another over the last 7,000 years. The one at its mouth today is under about 1,500 years old.',
    url: wiki('Mississippi_River_Delta'),
  },
  {
    name: 'Po Delta',
    label: NOT_MAPPED,
    lat: 44.9,
    lon: 12.3,
    from: ago(6_000),
    to: 1600,
    detail:
      'Ravenna and Adria were ports on the sea, and now lie inland behind the land the Po has built.',
    url: wiki('Po_(river)'),
  },
  {
    name: 'Netherlands',
    label: 'the coast as geologists map it',
    lat: 52.75,
    lon: 5.2,
    from: -5499,
    to: 1930,
    detail:
      'Drawn from the Dutch heritage agency’s maps, one every few centuries. Lakes and peat became the Zuiderzee in the Middle Ages, and its polders were drained between 1930 and 1968.',
    url: wiki('Zuiderzee'),
  },
  {
    name: 'Miletus’s gulf',
    label: RISING,
    lat: 37.58,
    lon: 27.32,
    from: -3999,
    to: 300,
    detail:
      'Miletus stood on a gulf that the Maeander river has since filled in, as others did at Ephesus, Pella and Utica. Drawn from the Ancient World Mapping Center’s maps, the oldest of 750 BCE; before that it reached further inland.',
    url: wiki('Miletus'),
  },
  {
    name: 'Aral Sea',
    label: 'before it dried up',
    lat: 44.9,
    lon: 59.6,
    from: 1911,
    to: 1994,
    detail:
      'The world’s fourth-largest lake shrank after 1960, when its rivers were turned to irrigation. Drawn from the water levels measured at the time.',
    url: wiki('Aral_Sea'),
  },
  {
    name: 'Aral Sea',
    label: 'far larger than today: not mapped',
    lat: 44.9,
    lon: 59.6,
    from: -3999,
    to: 1911,
    detail:
      'The lake has shrunk since 1960. Before measurements began in 1911 its level rose and fell, at times very low, and no open map shows its shores.',
    url: wiki('Aral_Sea'),
  },
]

export const coastNotesAt = (year: number) =>
  COAST_NOTES.filter((n) => n.from <= year && year < n.to)

/** How sure the modelled coastlines of a time are, or null where they hardly differ from today's. */
export function coastlinesCaveat(
  year: number,
  /** The world's average sea level then, compared with today (m), if known. */
  mean: number | null,
  units: Units,
): string | null {
  const bp = 1950 - year
  const level =
    mean !== null && Math.abs(mean) >= 1
      ? `about ${formatHeight(Math.abs(mean), units)} ${mean < 0 ? 'lower' : 'higher'} than today`
      : null
  if (bp > 80_000) {
    return `Estimated coastlines: today’s ground with the world’s average sea level of about this time${level ? `, ${level}` : ''}. How the ground has moved since, and where the ice sheets were, isn’t shown.`
  }
  if (bp > 26_000) {
    return 'Modelled coastlines and ice sheets. Studies of this time disagree on the sea’s level by tens of metres, so shores could lie far from those drawn.'
  }
  if (bp > 8_000) {
    return `Modelled coastlines and ice sheets of about ${formatYear(year)}${level ? `, when the sea stood ${level}` : ''}. Sandy ground is sea today.`
  }
  return null
}
