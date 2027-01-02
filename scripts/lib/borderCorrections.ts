/**
 * What scripts/build-borders-data.ts corrects in Cliopatria (see
 * corrections.ts for how). Two kinds of mistake are put right, and only where
 * the true name or date is well established:
 *
 *  - dates: Cliopatria redraws the world at sampled years, so most changes
 *    show up a few years late. The dates here are those of the treaty,
 *    proclamation or conquest that Wikipedia gives as the state's start or end.
 *    They are Gregorian (dates given in the Julian calendar are converted), to
 *    the day from 1400 and to the year before;
 *  - names: shapes filed under another state (Tehran in the Dutch East Indies,
 *    1895), and colonies and protectorates under their ruler's other colonies;
 *  - strays: squares of land given to a state far from it (Nazi Germany in
 *    Stockholm, Istanbul and Basra), handed back to the polity round them.
 *
 * Borders themselves are Cliopatria's, but for a few it can't hold or misses by
 * its pixels (West Berlin, early Rome, mandated Palestine), drawn here.
 */
import {
  startOf,
  type Area,
  type Corrections,
  type Hold,
  type Rename,
  type Shape,
  type Stray,
  type Succession,
  type Trim,
  type When,
} from './corrections.ts'
import type { Box } from '../../src/lib/polygons.ts'
import { BESSARABIA, EASTERN_FRONT } from './easternFront.ts'

/** A year BCE as an astronomical year. */
const bc = (year: number) => 1 - year
/** A point in a year BCE, by the month it falls in (its start). */
const month = (year: number, m: number) => bc(year) + Math.round(((m - 1) / 12) * 100) / 100

/** Several states whose shapes in one year hold for a while, each under its own name. */
const held = (names: string[], year: number, from: When, until: When): Hold[] =>
  names.map((name) => ({ shape: [[name, year]], from, until }))

/** Land that a ruler kept for some months after Cliopatria shows it as a new state. */
const still = (ruler: Shape, state: Shape, until: When, as?: string): Hold => ({
  shape: [ruler],
  ...(as ? { as } : {}),
  from: state[1],
  until,
  only: [state],
})

const MODERN_SUCCESSIONS: Succession[] = [
  // Britain and Ireland
  ['Commonwealth of England', 'Kingdom of England', '1660-06-08'],
  ['Kingdom of England', 'Kingdom of Great Britain', '1707-05-12'],
  ['Kingdom of Great Britain', 'United Kingdom', '1801-01-01'],
  ['Irish Free State', 'Éire', '1937-12-29'],
  // France
  ['Kingdom of France', 'French First Republic', '1792-09-21'],
  ['French First Republic', 'French Directory', '1795-11-02'],
  ['French Directory', 'French Consulate', '1799-11-10'],
  ['French Consulate', 'First French Empire', '1804-05-18'],
  ['July Monarchy', 'French Second Republic', '1848-02-24'],
  ['French Second Republic', 'Second French Empire', '1852-12-02'],
  ['Second French Empire', 'French Third Republic', '1870-09-04'],
  ['French Fourth Republic', 'French Fifth Republic', '1958-10-04'],
  // The Low Countries
  ['Union of Utrecht', 'Dutch Republic', '1581-08-05'],
  ['Dutch Republic', 'Batavian Republic', '1795-01-19'],
  // Germany and Austria
  ['Habsburg Monarchy', 'Austrian Empire', '1804-08-11'],
  ['German Empire', 'Weimar Republic', '1918-11-09'],
  ['Weimar Republic', 'Nazi Germany', '1933-01-30'],
  ['Federal Republic of Germany', 'Federated Republic of Germany', '1990-10-03'],
  ['Swiss Confederation', 'Helvetic Republic', '1798-04-12'],
  ['Helvetic Republic', 'Swiss Confederation', '1803-03-10'],
  // Italy and Iberia
  ['Papal States', 'Revolutionary Roman Republic', '1798-02-15'],
  ['Kingdom of Sardinia', 'Kingdom of Italy', '1861-03-17'],
  ['Kingdom of Portugal', 'Portuguese Republic', '1910-10-05'],
  ['Portuguese Republic', 'Estado Novo', '1933-04-11'],
  ['Estado Novo', 'Portugal', '1974-04-25'],
  ['Kingdom of Spain', 'First Spanish Republic', '1873-02-11'],
  ['First Spanish Republic', 'Kingdom of Spain', '1874-12-29'],
  ['Kingdom of Spain', 'Second Spanish Republic', '1931-04-14'],
  ['Francoist Spain', 'Kingdom of Spain', '1975-11-22'],
  // Eastern and northern Europe
  ['Kalmar Union', 'Denmark-Norway', '1523-06-16'],
  ['Principality of Serbia', 'Kingdom of Serbia', '1882-03-06'],
  ['United Principalities of Moldavia and Wallachia', 'Kingdom of Romania', '1881-03-26'],
  ['Principality of Bulgaria', 'Kingdom of Bulgaria', '1908-10-05'],
  ['Principality of Montenegro', 'Kingdom of Montenegro', '1910-08-28'],
  ['House of Jagiellon', 'Polish-Lithuanian Commonwealth', '1569-07-11'],
  ['Tsardom of Russia', 'Russian Empire', '1721-11-02'],
  ['Russian Empire', 'Russian Republic', '1917-09-14'],
  ['Union of Soviet Socialist Republics', 'Russian Federation', '1991-12-26'],
  ['Hungary', "Hungarian People's Republic", '1949-08-20'],
  ["Hungarian People's Republic", 'Hungary', '1989-10-23'],
  ['Kingdom of Romania', 'Socialist Republic of Romania', '1947-12-30'],
  ['Socialist Republic of Romania', 'Romania', '1989-12-22'],
  ["People's Republic of Bulgaria", 'Republic of Bulgaria', '1990-11-15'],
  ['Albania', "People's Socialist Republic of Albania", '1946-01-11'],
  ["People's Socialist Republic of Albania", 'Republic of Albania', '1991-04-29'],
  ['Kingdom of Yugoslavia', 'Socialist Federal Republic of Yugoslavia', '1945-11-29'],
  ['First Hellenic Republic', 'Kingdom of Greece', '1832-08-30'],
  ['Kingdom of Greece', 'Second Hellenic Republic', '1924-03-25'],
  ['Second Hellenic Republic', 'Kingdom of Greece', '1935-11-03'],
  ['Kingdom of Greece', 'Greek junta', '1967-04-21'],
  ['Greek junta', 'Third Hellenic Republic', '1974-07-24'],
  ['Ottoman Empire', 'Republic of Turkey', '1923-10-29'],
  // The Middle East
  ['Mamluk Sultanate', 'Ottoman Empire', '1517-02-01'],
  ['Kingdom of Egypt', 'Republic of Egypt', '1953-06-18'],
  ['Kingdom of Hejaz and Nejd', 'Kingdom of Saudi Arabia', '1932-09-23'],
  ['Kingdom of Yemen', 'Yemen Arab Republic', '1962-09-26'],
  ['Emirate of Kuwait', 'State of Kuwait', '1961-06-19'],
  ['Qatar', 'State of Qatar', '1971-09-03'],
  ['Trucial States', 'United Arab Emirates', '1971-12-02'],
  ['Sultanate of Muscat and Oman', 'Sultanate of Oman', '1970-08-09'],
  ['Qajar Dynasty', 'Pahlavi Dynasty', '1925-12-15'],
  ['Pahlavi Dynasty', 'Islamic Republic of Iran', '1979-02-11'],
  ['Emirate of Afghanistan', 'Kingdom of Afghanistan', '1926-06-09'],
  ['Kingdom of Afghanistan', 'Republic of Afghanistan', '1973-07-17'],
  // South and east Asia
  ['Lodi Dynasty', 'Mughal Empire', '1526-05-01'],
  ['British East India Company', 'British Raj', '1858-11-01'],
  ['Gorkha Kingdom', 'Kingdom of Nepal', '1768-09-25'],
  ['Kingdom of Nepal', 'Nepal', '2008-05-28'],
  ['Later Jin Dynasty', 'Qing Dynasty', '1636-05-15'],
  ['Qing Dynasty', 'Republic of China', '1912-02-12'],
  ['Republic of China', 'Empire of China', '1915-12-12'],
  ['Empire of China', 'Republic of China', '1916-03-22'],
  ['Communist Party of China', "People's Republic of China", '1949-10-01'],
  ['Great Mongol State', "Mongolian People's Republic", '1924-11-26'],
  ["Mongolian People's Republic", 'Mongolia', '1992-02-13'],
  ['Joseon', 'Korean Empire', '1897-10-12'],
  ['Ayutthaya Kingdom', 'Thonburi Kingdom', '1767-12-28'],
  ['Thonburi Kingdom', 'Rattanakosin Kingdom', '1782-04-06'],
  ['Rattanakosin Kingdom', 'Siam', '1932-06-24'],
  ['Dutch East Indies', 'Republic of Indonesia', '1949-12-27'],
  ['Khmer Republic', 'Khmer Rouge', '1975-04-17'],
  ['Khmer Rouge', "People's Republic of Kampuchea", '1979-01-10'],
  ["People's Republic of Kampuchea", 'Kingdom of Cambodia', '1993-09-24'],
  ['Kingdom of Laos', 'Communist Laos', '1975-12-02'],
  ['Burma', 'Union of Myanmar', '1989-06-18'],
  // Oceania
  ['Kingdom of Fiji', 'British Colonial Empire', '1874-10-10'],
  ['Territory of Papua and New Guinea', 'Papua New Guinea', '1975-09-16'],
  ['New Hebrides', 'Vanuatu', '1980-07-30'],
  // Africa
  ['United Arab Republic', 'Arab Republic of Egypt', '1971-09-02'],
  ['Natalia Republic', 'Colony of Natal', '1843-05-12'],
  ['Kingdom of Libya', 'Libyan Arab Republic', '1969-09-01'],
  ['Libyan Arab Republic', "Great Socialist People's Libyan Arab Jamahiriya", '1977-03-02'],
  ['Democratic Republic of the Congo', 'Zaire', '1971-10-27'],
  ['Zaire', 'Democratic Republic of the Congo', '1997-05-17'],
  ['Rhodesia', 'Zimbabwe Rhodesia', '1979-06-01'],
  ['Zimbabwe Rhodesia', 'Republic of Zimbabwe', '1980-04-18'],
  // The Americas
  ['New Netherland', 'English Colonial Empire', '1664-09-08'],
  ['First Mexican Empire', 'Federated Republic of Mexico', '1823-03-19'],
  ['Second Federal Republic of Mexico', 'Second Mexican Empire', '1864-04-10'],
  ['Second Mexican Empire', 'Mexico', '1867-06-21'],
  ['New Granada', 'Gran Colombia', '1819-12-17'],
  ['Gran Colombia', 'Republic of New Granada', '1831-11-17'],
  ['Republic of New Granada', 'Granadine Confederation', '1858-05-22'],
  ['Granadine Confederation', 'United States of Colombia', '1863-05-08'],
  ['United States of Colombia', 'Republic of Colombia', '1886-08-05'],
  ['Empire of Brazil', 'Brazilian Republic', '1889-11-15'],
  ['Republic of Cuba', 'Communist Cuba', '1959-01-01'],
]

const EARLY_SUCCESSIONS: Succession[] = [
  // Egypt and the Near East
  ['Early Dynastic Period of Egypt', 'Old Kingdom of Egypt', bc(2686)],
  ['Hyksos', 'New Kingdom of Egypt', bc(1550)],
  ['New Kingdom of Egypt', 'Twenty-first Dynasty of Egypt', bc(1077)],
  ['Twenty-first Dynasty of Egypt', 'Twenty-second Dynasty of Egypt', bc(943)],
  ['Neo-Assyrian Empire', 'Neo-Babylonian Empire', bc(609)],
  ['Lydia', 'Achaemenid Empire', bc(546)],
  ['Neo-Babylonian Empire', 'Achaemenid Empire', bc(539)],
  ['Parthian Empire', 'Sasanian Empire', 224],
  ['Rashidun Caliphate', 'Umayyad Caliphate', 661],
  // Rome and Byzantium
  ['Roman Kingdom', 'Roman Republic', bc(509)],
  ['Roman Republic', 'Roman Empire', bc(27)],
  ['Nicaean Empire', 'Byzantine Empire', 1261],
  // China, Korea and Japan
  ['Shang Dynasty', 'Zhou Dynasty', bc(1046)],
  ['Han Dynasty', 'Xin Dynasty', 9],
  ['Xin Dynasty', 'Han Dynasty', 23],
  ['Eastern Jin', 'Liu Song Dynasty', 420],
  ['Later Han', 'Later Zhou', 951],
  ['Northern Song', 'Southern Song', 1127],
  // South and south-east Asia
  ['Nanda Empire', 'Maurya Empire', bc(322)],
  ['Mamluk Dynasty', 'Khalji Dynasty', 1290],
  ['Khalji Dynasty', 'Tughlaq Dynasty', 1320],
  // Western Europe
  ['West Franks', 'Kingdom of France', 987],
  ['County of Savoy', 'Duchy of Savoy', '1416-02-19'],
  ['Kingdom of Wessex', 'Kingdom of England', 927],
  ['Emirate of Córdoba', 'Caliphate of Córdoba', 929],
  ['Kingdom of England', 'North Sea Empire', 1016],
  ['Kingdom of England', 'Norman England', 1066],
  ['Norman England', 'Angevin Empire', 1154],
  ['Novgorod Republic', 'Grand Principality of Moscow', '1478-01-24'],
]

const BEGINNINGS: [string, When][] = [
  ['Kingdom of Armenia', month(331, 11)],
  // The Frankish partition of 843, the Mongol khanates, China's Three and Ten Kingdoms
  ['Latin Empire', 1204],
  ['Nicaean Empire', 1204],
  ['Kalmar Union', 1397],
  ['West Franks', 843],
  ['East Franks', 843],
  ['Lotharingia', 843],
  ['Cao Wei', 220],
  ['Shu Han', 221],
  ['Former Shu', 907],
  ['Southern Wu', 907],
  ['Southern Chu', 907],
  ['Wuyue', 907],
  ['Later Liang Dynasty', 907],
  ['Yuan Dynasty', 1279],
  ['Golden Horde', 1260],
  ['Ilkhanate', 1260],
  ['Chagatai Khanate', 1260],
  ['Kingdom of Sweden', '1523-06-16'],
  // Europe
  ['Sovereign Principality of the United Netherlands', '1813-12-02'],
  ['Principality of Bulgaria', '1878-07-13'],
  ['Republic of Finland', '1917-12-06'],
  ['Estonia', '1918-11-11'],
  ['Republic of Latvia', '1918-11-18'],
  ['Republic of Lithuania', '1918-11-11'],
  ['Second Polish Republic', '1918-11-11'],
  ['Czechoslovakia', '1918-10-28'],
  ['Republic of Austria', '1918-11-12'],
  ['Kingdom of Romania', '1918-12-01'],
  ['Federal Republic of Germany', '1949-05-23'],
  ['Republic of Cyprus', '1960-08-16'],
  ['Malta', '1964-09-21'],
  ['Georgia', '1991-04-09'],
  ['Republic of Croatia', '1991-06-25'],
  ['Republic of Slovenia', '1991-06-25'],
  ['Republic of Estonia', '1991-08-20'],
  ['Republic of Latvia', '1991-08-21'],
  ['Ukraine', '1991-08-24'],
  ['Republic of Belarus', '1991-08-25'],
  ['Republic of Moldova', '1991-08-27'],
  ['Republic of Azerbaijan', '1991-08-30'],
  ['Kyrgyzstan', '1991-08-31'],
  ['Republic of Uzbekistan', '1991-09-01'],
  ['Former Yugoslav Republic of Macedonia', '1991-09-08'],
  ['Republic of Tajikistan', '1991-09-09'],
  ['Republic of Armenia', '1991-09-21'],
  ['Turkmenistan', '1991-10-27'],
  ['Kazakhstan', '1991-12-16'],
  // Asia and Oceania
  ['Lebanon', '1943-11-22'],
  ['Republic of the Philippines', '1946-07-04'],
  ['Kingdom of Laos', '1953-10-22'],
  ['Kingdom of Cambodia', '1953-11-09'],
  ['Democratic Republic of Vietnam', '1954-07-21'],
  ['Federation of Malaya', '1957-08-31'],
  ['Republic of Singapore', '1965-08-09'],
  ["People's Democratic Republic of Yemen", '1967-11-30'],
  ["People's Republic of Bangladesh", '1971-12-16'],
  ['Sultanate of Brunei', '1984-01-01'],
  ['East Timor', '2002-05-20'],
  ['Commonwealth of Australia', '1901-01-01'],
  ['Republic of Fiji', '1970-10-10'],
  ['Solomon Islands', '1978-07-07'],
  ['Provisional Priamurye Government', '1921-05-26'],
  // Africa
  ['Kingdom of Libya', '1951-12-24'],
  ['Ghana', '1957-03-06'],
  ['Guinea', '1958-10-02'],
  ['Republic of the Niger', '1960-08-03'],
  ["Republic of Côte d'Ivoire", '1960-08-07'],
  ['Republic of Chad', '1960-08-11'],
  ['Central African Republic', '1960-08-13'],
  ['Republic of the Congo', '1960-08-15'],
  ['Gabon', '1960-08-17'],
  ['Republic of Senegal', '1960-08-20'],
  ['Republic of Mali', '1960-09-22'],
  ['Federal Republic of Nigeria', '1960-10-01'],
  ['Mauritania', '1960-11-28'],
  ['Republic of Rwanda', '1962-07-01'],
  ['Republic of Burundi', '1962-07-01'],
  ["People's Democratic Republic of Algeria", '1962-07-05'],
  ['Republic of Uganda', '1962-10-09'],
  ['Malawi', '1964-07-06'],
  ['Zambia', '1964-10-24'],
  ['Republic of The Gambia', '1965-02-18'],
  ['Rhodesia', '1965-11-11'],
  ['Republic of Botswana', '1966-09-30'],
  ['Lesotho', '1966-10-04'],
  ['Mauritius', '1968-03-12'],
  ['Equatorial Guinea', '1968-10-12'],
  ['Mozambique', '1975-06-25'],
  ['Republic of Cabo Verde', '1975-07-05'],
  ['São Tomé and Príncipe', '1975-07-12'],
  ["People's Republic of Angola", '1975-11-11'],
  ['Republic of Djibouti', '1977-06-27'],
  // The Americas
  ['Empire of Haiti', '1804-01-01'],
  ['Río de la Plata', '1810-05-25'],
  ['Republic of Chile', '1818-02-12'],
  ['Republic of Peru', '1821-07-28'],
  ['First Mexican Empire', '1821-09-28'],
  ['United Provinces of Central America', '1823-07-01'],
  ['Venezuela', '1830-01-13'],
  ['Republic of Ecuador', '1830-05-13'],
  ['Dominican Republic', '1844-02-27'],
  ['Republic of Cuba', '1902-05-20'],
  ['Republic of Panama', '1903-11-03'],
  ['Jamaica', '1962-08-06'],
  ['Republic of Trinidad and Tobago', '1962-08-31'],
  ['Guyana', '1966-05-26'],
  ['Barbados', '1966-11-30'],
  ['Grenada', '1974-02-07'],
  ['Republic of Suriname', '1975-11-25'],
  ['Belize', '1981-09-21'],
]

/** The two Koreas, the mandate of Palestine and other areas Cliopatria has no shape of their own for. */
const KOREA: Area = [
  ['Republic of Korea', 1948],
  ["Democratic People's Republic of Korea", 1948],
]
// prettier-ignore
const PALESTINE: Area = {
  outline: [
    [34.9, 29.45], [34.22, 31.32], [33.9, 31.6], [34.6, 32.7], [34.9, 33.1], [35.1, 33.09],
    [35.3, 33.1], [35.5, 33.09], [35.57, 33.28], [35.64, 33.25], [35.62, 33.05], [35.64, 32.8],
    [35.57, 32.7], [35.56, 32.5], [35.55, 32.1], [35.53, 31.8], [35.5, 31.5], [35.47, 31.2],
    [35.4, 30.95], [35.2, 30.5], [35.15, 30.1], [35, 29.6], [34.9, 29.45],
  ],
}
/** …and its south, which the British took in 1917. */
// prettier-ignore
const SOUTH_PALESTINE: Area = {
  outline: [
    [34.9, 29.45], [34.22, 31.32], [33.9, 31.6], [34.5, 32.15], [35.55, 32.1], [35.5, 31.5],
    [35.4, 30.95], [35.2, 30.5], [34.9, 29.45],
  ],
}
const box = (west: number, south: number, east: number, north: number): Area => ({
  outline: [
    [west, south],
    [east, south],
    [east, north],
    [west, north],
    [west, south],
  ],
})
/** All that Italy held but the south of the peninsula, Sicily, Sardinia and Corsica, after the armistice of 1943: while the Allies came ashore at Salerno, and once they held Naples. */
// prettier-ignore
const ITALY_HELD_1943: [When, Area][] = [
  ['1943-09-10', { outline: [
    [5, 48], [30, 48], [30, 34], [19, 34], [19, 42.3], [16.2, 41.9], [15.9, 41.3], [15.3, 40.9],
    [15.1, 40.7], [14.7, 40.75], [14.55, 40.6], [13.5, 40.6], [10, 41.2], [10, 43.2], [5, 43.2], [5, 48],
  ] }],
  ['1943-10-01', { outline: [
    [5, 48], [30, 48], [30, 34], [19, 34], [19, 42.3], [14.4, 42.25], [13.9, 41.5], [13.6, 41.2],
    [10, 41.2], [10, 43.2], [5, 43.2], [5, 48],
  ] }],
]
/** The rest of ITALY_HELD_1943's box: south of its front, and west of it below Corsica's latitude. */
function italySouthOf(held: Area): Area {
  if (!('outline' in held)) throw new Error('Italy in 1943 is held by outlines')
  // The outline runs round the box's north and east, then from [19, 34] along the front to [5, 43.2].
  const front = held.outline.slice(3, -1).map(([lon, lat]): [number, number] => [lon, lat])
  return closed([...front, [5, 34]])
}
/**
 * The front in Italy from 1944, from the Adriatic to the Tyrrhenian Sea: the Allies held the
 * land south of it, Germany the land north of it, until the rising of 25 April 1945.
 */
// prettier-ignore
const ITALIAN_FRONT: [When, [number, number][]][] = [
  // The Gustav line, until the Allies took Rome
  [1944, [[19, 42.3], [14.4, 42.25], [13.9, 41.5], [13.6, 41.2], [8, 41.4]]],
  // Viterbo, Rieti and Pescara, freed in the week after Rome
  ['1944-06-05', [
    [19, 42.3], [14.3, 42.6], [13, 42.5], [12.3, 42.55], [11.6, 42.4], [10.5, 42.2], [8, 41.4],
  ]],
  // Lake Trasimeno, Perugia, Grosseto and Elba
  ['1944-06-20', [[19, 43], [13.8, 43.2], [13, 43.15], [12.2, 43.15], [11.8, 43], [9.5, 43], [8, 41.4]]],
  // Livorno, Arezzo, Ancona and the Arno below Florence
  ['1944-07-19', [
    [19, 43], [13.7, 43.65], [13, 43.62], [12, 43.55], [11.4, 43.7], [11.2, 43.74], [10.9, 43.68],
    [10.3, 43.62], [9.5, 43.2], [8, 41.4],
  ]],
  // Florence and Senigallia
  ['1944-08-04', [
    [19, 43], [13, 43.8], [12.3, 43.7], [11.4, 43.83], [11.1, 43.82], [10.9, 43.72], [10.3, 43.62],
    [9.5, 43.2], [8, 41.4],
  ]],
  // Pisa, Lucca, Pistoia and Pesaro: the Gothic line
  ['1944-09-02', [[19, 43], [12.8, 43.95], [11.2, 44], [10.2, 43.9], [9.5, 43], [8, 41.4]]],
  // Rimini
  ['1944-09-21', [
    [19, 43], [12.6, 44.15], [12, 44.1], [11.2, 44.05], [10.2, 43.9], [9.5, 43], [8, 41.4],
  ]],
  // The winter line, from the Riviera to Lake Comacchio, held until the spring offensive
  [1945, [
    [19, 44.55], [12.25, 44.55], [11.9, 44.3], [11.3, 44.22], [10.5, 44.07], [10.17, 43.98],
    [9.6, 43.9], [7.6, 43.7],
  ]],
]
/** The Anzio beachhead. */
const ANZIO = box(12.45, 41.43, 12.85, 41.6)

/** Adjara, Ottoman south of the Choloki until 1878. */
const ADJARA = box(41.45, 41.3, 42.6, 41.86)
/** The Kars and Kağızman districts (not Ardahan, held by Georgia in 1919–20). */
const KARS = box(42.3, 39.95, 43.8, 40.95)
/** Batum, Artvin, Ardahan and Kars, ceded to Russia at Berlin in 1878. */
const BATUM_OBLAST = box(41.4, 39.95, 43.8, 41.86)
const MALACCA = box(102.0, 2.05, 102.55, 2.5)
const REUNION = box(55.1, -21.5, 55.9, -20.8)
const MAURITIUS = box(57.2, -20.6, 57.9, -19.9)
const TASMANIA = box(143.5, -44, 149, -39.5)
const KING_GEORGE_SOUND = box(117.5, -35.2, 118.3, -34.7)
const SWAN_RIVER = box(115.4, -33, 116.6, -31.4)
const PORT_PHILLIP = box(144.3, -38.4, 145.4, -37.5)
const ADELAIDE = box(138.3, -35.4, 139, -34.5)
/** Northland and Auckland, as far south as the Firth of Thames. */
const NORTHLAND = box(172.5, -37.3, 175.9, -34.3)
/** The Union's border states, Kentucky and West Virginia among them. */
// prettier-ignore
const BORDER_STATES: Area = {
  outline: [
    [-95.9, 41], [-95.9, 36.5], [-89.5, 36.5], [-83.7, 36.6], [-81.9, 37.4], [-80.3, 37.5],
    [-79, 38.7], [-77.7, 39.3], [-77.05, 38.8], [-76.2, 37.9], [-75, 38], [-74.8, 41], [-95.9, 41],
  ],
}

/** Attica, Euboea, the Aegean and its northern coast: Athens' allies, whom Cliopatria leaves out. */
// prettier-ignore
const AEGEAN: Area = {
  outline: [
    [23.3, 37.6], [23.3, 38.25], [23.9, 38.4], [22.9, 38.95], [23.3, 39.3], [24, 39.9], [23, 40.1],
    [23, 40.6], [27, 41.3], [29.3, 41.3], [29.3, 40], [28.5, 36], [24, 36], [23.3, 37.6],
  ],
}
/** Greece south of Thessaly, without Laconia. */
// prettier-ignore
const GREECE: Area = {
  outline: [
    [20.9, 39.2], [20.9, 38.2], [21, 37.6], [21.5, 36.7], [22, 36.9], [22.1, 37.3], [24.5, 37.3],
    [24.8, 38.3], [23.3, 39.2], [20.9, 39.2],
  ],
}

/**
 * The satrapies Alexander took one after another, roughly outlined: each only
 * says which part of Cliopatria's shape changes hands, so its outer edges lie
 * beyond the empire's, and neighbours share their corners.
 */
const SATRAPIES = {
  // prettier-ignore
  westernAnatolia: { outline: [[25, 35.9], [31.8, 35.9], [31.5, 38], [30.5, 39], [30.5, 41.5], [25, 41.5], [25, 35.9]] },
  // Cilicia and Cappadocia, east of Gordion, and the coast of Syria
  // prettier-ignore
  easternAnatolia: { outline: [[32.3, 35.9], [32.9, 37.2], [33.6, 38.3], [33.4, 39.2], [34.2, 40.2], [33.6, 41], [34, 42.5], [38, 42.5], [38, 33], [34.9, 33], [34.9, 35.9], [32.3, 35.9]] },
  cyprus: {
    outline: [
      [32, 34.4],
      [34.8, 34.4],
      [34.8, 35.8],
      [32, 35.8],
      [32, 34.4],
    ],
  },
  // prettier-ignore
  levant: { outline: [[34.2, 31.25], [34.9, 29], [40, 29], [40, 37.2], [35.5, 37.2], [35.5, 36.3], [34, 33.5], [34.2, 31.25]] },
  // prettier-ignore
  egypt: { outline: [[24, 22], [37, 22], [34.9, 29], [34.2, 31.25], [34, 33.5], [24, 33.5], [24, 22]] },
  // Mesopotamia, Babylonia and Susiana
  // prettier-ignore
  mesopotamia: { outline: [[37, 38.5], [42, 38], [44.5, 36.8], [46, 35], [47.5, 33.5], [49.5, 32.5], [50, 30.2], [48.5, 29], [42, 29], [37, 33], [37, 38.5]] },
  // prettier-ignore
  persis: { outline: [[50, 30.2], [49.5, 32.5], [51.5, 32.2], [54, 31], [56, 29], [55.5, 25], [50, 25], [48.5, 29], [50, 30.2]] },
  // Media, Hyrcania and Parthia
  // prettier-ignore
  media: { outline: [[44.5, 36.8], [44, 39.5], [49, 38.9], [54, 39.5], [58.5, 38.5], [58.5, 34], [54, 31], [51.5, 32.2], [49.5, 32.5], [47.5, 33.5], [46, 35], [44.5, 36.8]] },
  // Areia, Drangiana and Carmania
  // prettier-ignore
  areia: { outline: [[58.5, 38.5], [62, 36.5], [64, 35.3], [64.6, 34], [63.6, 32.6], [64.2, 31.2], [63.2, 29.5], [62.4, 27.5], [62, 25], [55.5, 25], [56, 29], [54, 31], [58.5, 34], [58.5, 38.5]] },
  // Arachosia, Gedrosia and the Paropamisadae
  // prettier-ignore
  arachosia: { outline: [[62, 25], [62.4, 27.5], [63.2, 29.5], [64.2, 31.2], [63.6, 32.6], [64.6, 34], [64, 35.3], [67, 35.2], [70, 35.7], [70, 34.4], [69.5, 33], [68, 30], [67, 24], [62, 24], [62, 25]] },
  // …with Margiana
  // prettier-ignore
  bactria: { outline: [[58.5, 38.5], [62, 39], [65, 37.6], [67.5, 37.2], [70, 37.5], [71.5, 37.8], [71.5, 36.3], [70, 35.7], [67, 35.2], [64, 35.3], [62, 36.5], [58.5, 38.5]] },
  // prettier-ignore
  sogdiana: { outline: [[62, 39], [63, 42], [63, 45], [75, 45], [75, 38], [71.5, 37.8], [70, 37.5], [67.5, 37.2], [65, 37.6], [62, 39]] },
  khwarazm: {
    outline: [
      [50, 38],
      [58.5, 38.5],
      [62, 39],
      [63, 42],
      [63, 46],
      [50, 46],
      [50, 38],
    ],
  },
  // What Darius still held after Gaugamela, without Armenia and the Black Sea coast
  // prettier-ignore
  east: { outline: [[44, 24], [44.5, 36.8], [49, 38.9], [49, 46], [76, 46], [76, 24], [44, 24]] },
  // prettier-ignore
  gandhara: { outline: [[70, 34.4], [70, 35.7], [71.5, 36.3], [71.5, 37.8], [75, 38], [75, 24], [67, 24], [68, 30], [69.5, 33], [70, 34.4]] },
  // The lower Indus
  // prettier-ignore
  sindh: { outline: [[66, 23], [71, 23], [71, 29.5], [68, 30], [66, 30], [66, 23]] },
} satisfies Record<string, Area>

/** Alexander's empire at its widest in Asia (filed under Ptolemy), and the Persian one it replaced. */
const ALEXANDERS: Area = [
  ['Ptolemaic Kingdom', bc(326)],
  ['Achaemenid Empire', bc(333)],
]
/** Land Alexander holds from a date until the year Cliopatria draws his whole empire. */
const taken = (when: number, ...satrapies: (keyof typeof SATRAPIES)[]): Hold[] =>
  satrapies.map((name) => ({
    shape: ALEXANDERS,
    as: 'Macedonian Empire',
    from: when,
    until: bc(326),
    only: SATRAPIES[name],
  }))
/** Asia Minor, and Greece across the Aegean from it, which Mithridates of Pontus held for a while. */
const ASIA_MINOR = box(25.9, 35.8, 41, 42.3)
const AEGEAN_GREECE = box(20, 35.8, 25.9, 41.5)
/** When Alexander died: 11 June 323 BCE in the Julian calendar. */
const ALEXANDERS_DEATH = month(323, 6.4)

/** The city of Rome and its fields, which Cliopatria's first shapes leave just outside them. */
// prettier-ignore
const ROME: Area = {
  outline: [
    [12.25, 41.72], [12.45, 41.7], [12.68, 41.8], [12.7, 41.95], [12.55, 42.06], [12.35, 42.05],
    [12.25, 41.72],
  ],
}

/**
 * Western Germany from the Revolution to 1866, where Cliopatria files most
 * shapes under a neighbour: Nassau drawn half a degree west (over Bonn and
 * Koblenz), Frankfurt over Mainz, Hanover over Kassel, the French Rhineland
 * left out from 1794 to 1805 and drawn east of the Rhine in 1805.
 */
const closed = (points: [number, number][]): Area => ({ outline: [...points, points[0]] })
/** The Rhine's west bank, Bingen to the Dutch border (north to south), and the Lauter. */
// prettier-ignore
const RHINE_NORTH: [number, number][] = [
  [6.15, 51.86], [6.4, 51.78], [6.59, 51.66], [6.73, 51.42], [6.69, 51.34], [6.765, 51.23],
  [6.84, 51.12], [6.96, 51.03], [6.97, 50.94], [7.03, 50.84], [7.115, 50.735], [7.19, 50.65],
  [7.255, 50.57], [7.43, 50.44], [7.55, 50.39], [7.607, 50.36], [7.62, 50.28], [7.61, 50.22],
  [7.715, 50.15], [7.765, 50.075], [7.82, 50.0], [7.9, 49.975],
]
// prettier-ignore
const RHINE_SOUTH: [number, number][] = [
  [8.0, 49.99], [8.12, 50.0], [8.24, 50.02], [8.278, 50.0], [8.33, 49.95], [8.37, 49.87],
  [8.46, 49.75], [8.4, 49.65], [8.375, 49.63], [8.45, 49.52], [8.455, 49.48], [8.45, 49.32],
  [8.38, 49.22], [8.3, 49.1], [8.23, 48.97],
]
/** The French departments of the Roer, Rhine-and-Moselle and Saar (from the north of the Saar to Bingen). */
// prettier-ignore
const LEFT_BANK_NORTH = closed([
  ...RHINE_NORTH, [7.75, 49.85], [7.45, 49.75], [7.2, 49.5], [7.1, 49.3], [7.0, 49.1], [6.7, 49.25],
  [6.5, 49.45], [6.4, 49.75], [6.1, 50.15], [5.95, 50.75], [5.95, 51.85],
])
/** …and with Mont-Tonnerre (Mainz, Worms, Speyer, the Palatinate) the whole left bank. */
// prettier-ignore
const LEFT_BANK = closed([
  ...RHINE_NORTH, ...RHINE_SOUTH, [7.9, 49.02], [7.5, 49.05], [7.0, 49.1], [6.7, 49.25],
  [6.5, 49.45], [6.4, 49.75], [6.1, 50.15], [5.95, 50.75], [5.95, 51.85],
])
/** …and Mont-Tonnerre alone, which Austria and Bavaria ran together from June 1814. */
// prettier-ignore
const MONT_TONNERRE = closed([
  [7.9, 49.975], ...RHINE_SOUTH, [7.9, 49.02], [7.5, 49.05], [7.0, 49.1], [7.1, 49.3], [7.2, 49.5],
  [7.45, 49.75], [7.75, 49.85],
])
/** Rhenish Hesse, the Grand Duchy of Hesse's land west of the Rhine from 1816. */
// prettier-ignore
const RHEINHESSEN = closed([
  [7.6, 49.95], [7.9, 49.975], ...RHINE_SOUTH.slice(0, 9), [8.4, 49.6], [7.6, 49.55],
])
/** Germany east of the Rhine from Koblenz to Mannheim. */
// prettier-ignore
const EAST_OF_RHINE = closed([
  [7.607, 51.6], ...RHINE_NORTH.slice(15), ...RHINE_SOUTH.slice(0, 11), [8.5, 49.3], [10.5, 49.3],
  [10.5, 51.6],
])
/** …and its south, to the Main and a little beyond. */
// prettier-ignore
const MAIN_VALLEY = closed([
  [7.9, 49.975], ...RHINE_SOUTH.slice(0, 11), [8.5, 49.3], [10.5, 49.3], [10.5, 50.3], [7.9, 50.3],
])
/** Germany east of the Rhine from Koblenz to the Dutch border. */
// prettier-ignore
const EAST_BANK_NORTH = closed([...RHINE_NORTH.slice(0, 16), [8.5, 50.36], [8.5, 52.5], [6.15, 52.5]])
/** The Bavarian Palatinate's strip along the Rhine, which Cliopatria gives to Baden. */
// prettier-ignore
const PALATINATE_RHINE = closed([
  [8.0, 48.97], ...RHINE_SOUTH.slice(9).reverse(), [8.4, 49.6], [8.2, 49.6], [8.0, 49.3],
])
/** The Duchy of Nassau from the Congress of Vienna: the Rheingau, the Taunus, the Lahn and Dillenburg. */
// prettier-ignore
const NASSAU = closed([
  [7.6, 50.31], [7.72, 50.4], [7.75, 50.52], [7.8, 50.66], [7.95, 50.75], [8.12, 50.83],
  [8.27, 50.8], [8.33, 50.68], [8.3, 50.55], [8.38, 50.46], [8.55, 50.36], [8.6, 50.22],
  [8.55, 50.1], [8.3, 50.01], [8.12, 50.02], [7.92, 49.97], [7.78, 50.05], [7.65, 50.2],
])
/** …and as it was formed in 1806: without Dillenburg (Berg's), with Ehrenbreitstein and Neuwied. */
// prettier-ignore
const NASSAU_1806 = closed([
  [7.44, 50.44], [7.55, 50.48], [7.75, 50.52], [7.95, 50.55], [8.3, 50.55], [8.38, 50.46],
  [8.55, 50.36], [8.6, 50.22], [8.55, 50.1], [8.3, 50.01], [8.12, 50.02], [7.92, 49.97],
  [7.78, 50.05], [7.65, 50.2], [7.607, 50.33], [7.61, 50.36], [7.56, 50.405], [7.46, 50.43],
])
/** The city of Frankfurt and its villages. */
const FRANKFURT = box(8.6, 50.06, 8.76, 50.19)
/** Kassel and the Hessian land north to the Diemel, which Cliopatria's Hanover covers. */
// prettier-ignore
const KASSEL = closed([[9.1, 51.0], [10.2, 51.0], [10.2, 51.37], [9.6, 51.37], [9.6, 51.72], [9.1, 51.72]])
/** Everywhere else in northern Germany: where Hanover's shapes may stand. */
// prettier-ignore
const NOT_KASSEL = closed([
  [5, 51.72], [9.6, 51.72], [9.6, 51.37], [10.2, 51.37], [10.2, 51.0], [12, 51.0], [12, 55], [5, 55],
])
/** …of which Hanover's old land, restored in November 1813 (East Frisia and Osnabrück came in 1815). */
// prettier-ignore
const HANOVER_CORE = closed([
  [8.5, 51.72], [9.6, 51.72], [9.6, 51.37], [10.2, 51.37], [10.2, 51.0], [11.7, 51.0], [11.7, 53.9],
  [8.5, 53.9],
])
// Enclaves, microstates and border towns that Cliopatria leaves out, misplaces or draws on the
// wrong side of a coarse border. Outlines to the nearest kilometre or two.
// prettier-ignore
const CEUTA = closed([[-5.382, 35.915], [-5.343, 35.87], [-5.26, 35.87], [-5.26, 35.93], [-5.382, 35.93]])
// prettier-ignore
const MELILLA = closed([
  [-2.965, 35.31], [-2.972, 35.29], [-2.955, 35.27], [-2.93, 35.265], [-2.91, 35.27], [-2.91, 35.32],
  [-2.95, 35.32],
])
const GIBRALTAR = box(-5.37, 36.105, -5.335, 36.155)
/** The Tangier zone, from Cape Spartel to past the city. */
const TANGIER = box(-5.95, 35.62, -5.65, 35.82)
/** Monaco with Menton and Roquebrune, which broke away in 1848 and went to France in 1861. */
// prettier-ignore
const MONACO_ALL = closed([
  [7.405, 43.724], [7.405, 43.752], [7.44, 43.775], [7.47, 43.8], [7.53, 43.8], [7.53, 43.775],
  [7.5, 43.76], [7.47, 43.745], [7.44, 43.73], [7.44, 43.724],
])
const MONACO = box(7.405, 43.724, 7.44, 43.752)
// prettier-ignore
const MENTON = closed([
  [7.44, 43.73], [7.44, 43.775], [7.47, 43.8], [7.53, 43.8], [7.53, 43.775], [7.5, 43.76], [7.47, 43.745],
])
// prettier-ignore
const SAN_MARINO = closed([
  [12.4, 43.94], [12.43, 43.99], [12.5, 43.99], [12.52, 43.93], [12.47, 43.89], [12.42, 43.9],
])
// prettier-ignore
const ANDORRA = closed([
  [1.41, 42.49], [1.45, 42.6], [1.53, 42.65], [1.72, 42.62], [1.79, 42.57], [1.72, 42.5], [1.66, 42.47],
  [1.53, 42.43], [1.44, 42.44],
])
/** The canton of Geneva, which Cliopatria leaves in Savoy and then France. */
// prettier-ignore
const GENEVA = closed([
  [5.96, 46.14], [5.97, 46.2], [6.05, 46.24], [6.12, 46.28], [6.18, 46.31], [6.24, 46.31], [6.3, 46.26],
  [6.29, 46.2], [6.2, 46.17], [6.13, 46.14], [6.05, 46.13],
])
// prettier-ignore
const BASEL = closed([
  [7.555, 47.535], [7.565, 47.575], [7.59, 47.59], [7.64, 47.6], [7.69, 47.59], [7.68, 47.53], [7.6, 47.52],
])
// prettier-ignore
const SINGAPORE = closed([
  [103.6, 1.2], [104.1, 1.2], [104.1, 1.4], [103.98, 1.425], [103.85, 1.45], [103.7, 1.45], [103.6, 1.35],
])
/** Portuguese India: Goa's island (1510), the Old Conquests (1543), all of Goa (1788). */
const TISWADI = box(73.78, 15.42, 73.98, 15.53)
// prettier-ignore
const OLD_CONQUESTS = closed([
  [73.72, 15.72], [73.95, 15.7], [73.98, 15.5], [74.05, 15.35], [74.05, 15.05], [73.92, 15.05],
  [73.85, 15.3], [73.75, 15.45],
])
// prettier-ignore
const GOA = closed([
  [73.68, 15.72], [73.85, 15.8], [74.0, 15.8], [74.2, 15.65], [74.34, 15.3], [74.25, 15.0], [74.1, 14.9],
  [73.95, 14.95], [73.85, 15.25], [73.75, 15.45],
])
const DAMAN = box(72.82, 20.36, 72.92, 20.48)
const DIU = box(70.86, 20.69, 71.0, 20.745)
// prettier-ignore
const DADRA_NAGAR_HAVELI = closed([
  [72.95, 20.08], [73.05, 20.05], [73.2, 20.1], [73.22, 20.25], [73.1, 20.35], [72.98, 20.32], [72.95, 20.2],
])
/** French India, which Cliopatria gives to Britain and then India from 1803. */
const PONDICHERRY = box(79.74, 11.86, 79.86, 12.03)
const KARAIKAL = box(79.73, 10.83, 79.87, 11.02)
const MAHE = box(75.51, 11.68, 75.57, 11.72)
const YANAM = box(82.18, 16.71, 82.25, 16.76)
const CHANDERNAGORE = box(88.33, 22.84, 88.39, 22.88)
/** Leased territories in China: Kiautschou (Qingdao) and Weihaiwei. */
const KIAUTSCHOU = box(120.1, 35.95, 120.6, 36.4)
const WEIHAIWEI = box(121.9, 37.25, 122.3, 37.55)
// prettier-ignore
const WALVIS_BAY = closed([
  [14.5, -22.69], [14.75, -22.69], [14.85, -23.0], [14.8, -23.4], [14.4, -23.4], [14.4, -22.9],
])
/** Italy's land beside Gorizia, then the Free Territory's Zone A (Trieste), east of Cliopatria's border. */
// prettier-ignore
const GORIZIA_KARST = closed([
  [13.55, 45.95], [13.635, 45.955], [13.615, 45.9], [13.6, 45.86], [13.63, 45.82], [13.66, 45.79],
  [13.55, 45.79],
])
// prettier-ignore
const TRIESTE = closed([
  [13.55, 45.79], [13.66, 45.79], [13.7, 45.78], [13.77, 45.74], [13.83, 45.7], [13.86, 45.665],
  [13.88, 45.64], [13.87, 45.61], [13.82, 45.6], [13.78, 45.59], [13.72, 45.595], [13.65, 45.6],
  [13.55, 45.7],
])
/** Zara, an Italian enclave in Dalmatia between the wars. */
const ZARA = box(15.15, 44.07, 15.3, 44.17)
/** The land round Vilnius that the Soviet Union handed to Lithuania in October 1939. */
// prettier-ignore
const VILNIUS_1939 = closed([
  [24.6, 54.55], [24.9, 54.95], [25.5, 55.1], [26.0, 54.95], [25.8, 54.55], [25.2, 54.3], [24.8, 54.35],
])
/** Narva, Estonian west of its river; Pechory, Estonian between the wars and Russian since. */
const NARVA = box(28.05, 59.33, 28.205, 59.43)
const PECHORY = box(27.56, 57.76, 27.7, 57.86)
/** Slovakia north of the line of the First Vienna Award (2 November 1938), in the west… */
// prettier-ignore
const AWARD_NORTH_WEST = closed([
  [16.8, 48.1], [17.25, 48.08], [17.45, 48.15], [17.73, 48.25], [17.95, 48.2], [18.15, 48.18],
  [18.4, 48.25], [18.7, 48.3], [19.1, 48.3], [19.1, 49.7], [16.8, 49.7],
])
/** …and the land south of it in the east, which went to Hungary. */
// prettier-ignore
const AWARD_EAST = closed([
  [19.1, 47.9], [19.1, 48.3], [19.5, 48.42], [19.9, 48.47], [20.3, 48.65], [20.6, 48.75], [21.0, 48.78],
  [21.3, 48.8], [21.6, 48.7], [22.0, 48.65], [22.4, 48.7], [22.8, 48.55], [23.2, 48.35], [23.2, 47.9],
])
/** The Los Angeles basin, from San Gabriel's mission (1771), outside Cliopatria's coastal strip. */
// prettier-ignore
const LA_BASIN = closed([
  [-118.6, 34.0], [-118.5, 34.2], [-118.0, 34.2], [-117.6, 34.1], [-117.6, 33.8], [-118.0, 33.7],
  [-118.4, 33.75],
])
/** The County of Nice east of the Var, without Monaco, Menton and Roquebrune, or Tende and La Brigue. */
// prettier-ignore
const NICE = closed([
  [7.195, 43.655], [7.17, 43.75], [7.12, 43.84], [6.95, 43.88], [6.87, 43.95], [6.86, 44.1],
  [6.9, 44.25], [6.95, 44.36], [7.1, 44.3], [7.25, 44.15], [7.42, 44.12], [7.5, 44.02], [7.53, 43.93],
  [7.53, 43.8], [7.47, 43.8], [7.44, 43.775], [7.405, 43.752], [7.405, 43.724], [7.33, 43.69],
  [7.26, 43.69],
])
/** Fiume (Rijeka) west of the Rječina, Italian from 1924, and before that a free state. */
const FIUME = box(14.36, 45.32, 14.448, 45.37)
/** Istria south of Trieste's zone, Italian between the wars. */
// prettier-ignore
const ISTRIA = closed([
  [13.72, 45.6], [13.5, 45.5], [13.55, 45.1], [13.75, 44.85], [13.95, 44.8], [14.1, 45.0], [14.2, 45.15],
  [14.3, 45.33], [14.36, 45.36], [14.2, 45.48], [14.0, 45.55], [13.85, 45.58],
])
/** The Panama Canal Zone, about 8 km either side of the canal. */
// prettier-ignore
const CANAL_ZONE = closed([
  [-79.93, 9.4], [-79.83, 9.38], [-79.6, 9.2], [-79.53, 9.0], [-79.54, 8.9], [-79.62, 8.88], [-79.75, 9.0],
  [-79.95, 9.25], [-80.02, 9.33],
])
/** Piedmont round Turin and Cuneo (not Asti, Vercelli or Alba, which came to Savoy later). */
const PIEDMONT_CORE = box(6.6, 44.05, 7.95, 45.6)
/** Piedmont and the Aosta valley, not Savoy or Nice (French from 1792). */
const PIEDMONT = box(6.95, 44.0, 9.3, 46.5)
const AOSTA_VALLEY = box(6.8, 45.45, 7.95, 46.0)
/** Turin, Chieri, Chivasso and Pinerolo, which France kept after 1559. */
const TURIN = box(7.3, 44.85, 7.95, 45.2)
const FALKLANDS = box(-61.5, -52.5, -57.6, -50.9)
/** The Dodecanese, Rhodes to Patmos (only the islands: Greece's shape there). */
const DODECANESE = box(26.15, 35.3, 28.3, 37.45)
const CORSICA = box(8.5, 41.3, 9.6, 43.05)
/** Tunisia (only the land Cliopatria gives Germany in 1943). */
const TUNISIA = box(7.5, 30, 11.56, 37.6)
/** Libya's parts in the desert war (only Italy's and Britain's shapes, so not Egypt or Tunisia). */
const TRIPOLITANIA = box(9.3, 19, 19, 34)
const CYRENAICA = box(19, 19, 26, 34)
/** Cyrenaica either side of the Gazala line, west of Tobruk. */
const WEST_OF_GAZALA = box(19, 19, 23.2, 34)
const EAST_OF_GAZALA = box(23.2, 19, 26, 34)
const FEZZAN = box(9.3, 21.5, 19, 30)
/** The perimeter Tobruk's garrison held through the siege of 1941. */
const TOBRUK = box(23.65, 31.8, 24.25, 32.15)

/** France's governments while the Rhineland was French, each from its first day. */
const FRENCH_REGIMES: [string, When][] = [
  ['French First Republic', '1792-09-21'],
  ['French Directory', '1795-11-02'],
  ['French Consulate', '1799-11-10'],
  ['First French Empire', '1804-05-18'],
]
/** Governments of Spain, from the Restoration. */
const SPANISH_REGIMES: [string, When][] = [
  ['Kingdom of Spain', '1874-12-29'],
  ['Second Spanish Republic', '1931-04-14'],
  ['Spanish Nationalists', '1936-07-18'],
  ['Francoist Spain', '1939-04-01'],
  ['Kingdom of Spain', '1975-11-22'],
]
/** Portugal's empire in Asia, under Cliopatria's names for it. */
const PORTUGUESE_REGIMES: [string, When][] = [
  ['Portuguese Empire', 1500],
  ['Portuguese Colonies', 1564],
  ['Portuguese Republic', '1910-10-05'],
  ['Estado Novo', '1933-04-11'],
]
const SWISS_REGIMES: [string, When][] = [
  ['Swiss Confederation', 1291],
  ['Helvetic Republic', '1798-04-12'],
  ['Swiss Confederation', '1803-03-10'],
]
/** Britain's colonies, under Cliopatria's names for them. */
const BRITISH_REGIMES: [string, When][] = [
  ['English Colonial Empire', 1600],
  ['British Colonial Empire', '1707-05-01'],
  ['Kingdom of Great Britain', 1794],
  ['United Kingdom', 1801],
  ['British Empire', 1803],
  ['British Overseas Territories', 2000],
]
const SOUTH_AFRICAN_REGIMES: [string, When][] = [
  ['British Cape Colony', 1806],
  ['British Africa', 1885],
  ['Union of South Africa', '1910-05-31'],
  ['South Africa', 1932],
]
const CALIFORNIAN_REGIMES: [string, When][] = [
  ['Spanish Empire', 1700],
  ['First Mexican Empire', '1821-09-28'],
  ['Federated Republic of Mexico', '1823-03-19'],
  ['Centralist Republic of Mexico', 1836],
  ['Second Federal Republic of Mexico', 1846],
  ['United States of America', 1848],
]

/** Nice since 1860: French, in the war Vichy's, then Italian-held and German-held. */
const NICE_REGIMES: [string, When][] = [
  ['Second French Empire', '1860-06-14'],
  ['French Third Republic', '1870-09-04'],
  ['Vichy France', '1940-06-22'],
  ['Kingdom of Italy', '1942-11-11'],
  ['Nazi Germany', '1943-09-09'],
  ['Provisional Government of the French Republic', '1944-08-28'],
  ['French Fourth Republic', '1946-10-27'],
  ['French Fifth Republic', '1958-10-04'],
]
/** Menton and Roquebrune: French, Italian-held from France's armistice with Italy, then German. */
const MENTON_REGIMES: [string, When][] = [
  ['French Third Republic', '1870-09-04'],
  ['Kingdom of Italy', '1940-06-25'],
  ['Nazi Germany', '1943-09-09'],
  ['Provisional Government of the French Republic', '1944-09-06'],
  ['French Fourth Republic', '1946-10-27'],
  ['French Fifth Republic', '1958-10-04'],
]

/** An area held from one date to another, under each of a state's governments in turn. */
const inTurn =
  (regimes: [string, When][]) =>
  (shape: Area, from: When, until: When): Hold[] => {
    const [a, b] = [startOf(from), startOf(until)]
    return regimes.flatMap(([name, start], i): Hold[] => {
      const next = regimes[i + 1]?.[1]
      const [s, e] = [Math.max(a, startOf(start)), next ? Math.min(b, startOf(next)) : b]
      if (!(s < e)) return []
      return [{ shape, as: name, from: s === a ? from : start, until: e === b ? until : next! }]
    })
  }
const french = inTurn(FRENCH_REGIMES)
const spanish = inTurn(SPANISH_REGIMES)
const portuguese = inTurn(PORTUGUESE_REGIMES)
const swiss = inTurn(SWISS_REGIMES)

const TRIMS: Trim[] = [
  // The Hittite empire didn't outlive its capital, abandoned about 1180 BCE
  { name: 'Hittites', from: bc(1180), until: bc(1151) + 1, only: null },
  {
    name: 'Achaemenid Empire',
    from: month(331, 11),
    until: month(329, 8),
    only: SATRAPIES.east,
  },
  {
    name: 'Achaemenid Empire',
    from: month(329, 8),
    until: bc(326),
    only: SATRAPIES.khwarazm,
  },
  // Nothing says the Nandas held the lower Indus, whose own rulers Alexander met there
  {
    name: 'Nanda Empire',
    from: bc(333),
    until: bc(323),
    only: [['Nanda Empire', bc(323)]],
  },
  // The Successors, before Alexander died
  ...['Kingdom of Lysimachus', 'Laomedon', 'Perdiccas'].map((name) => ({
    name,
    from: bc(323),
    until: ALEXANDERS_DEATH,
    only: null,
  })),
]

const RENAMES: Rename[] = [
  // Cliopatria has the names of Wei, round Daliang, and its northern neighbour Zhao the wrong way
  // round ('State of Zhao' gets its short name back in `respelled`)
  { name: 'Wei', to: 'State of Zhao', from: bc(404), until: bc(222) },
  { name: 'Zhao', to: 'Wei', from: bc(404), until: bc(225) },
  { name: 'Qin', to: 'Qin Dynasty', from: bc(221), until: bc(218) },
  // Babur's Kabul was already the Mughals' when he won Delhi
  { name: 'Timurid Empire', to: 'Mughal Empire', from: 1526, until: 1529 },
  // The ancient world
  { name: 'Assyrian Egypt', to: 'Neo-Assyrian Empire', from: bc(650), until: bc(615) },
  { name: 'Ptolemaic Kingdom', to: 'Macedonian Empire', from: bc(331), until: bc(323) },
  // What the Persians last held that Alexander never took
  { name: 'Achaemenid Empire', to: 'Khwarazm', from: month(329, 8), until: bc(326) },
  { name: 'Greek Colonies', to: 'Greek City-States', from: bc(271), until: bc(225) },
  { name: 'Ptolemaic Kingdom', to: 'Roman Empire', from: bc(31), until: bc(27) },
  // Palmyra's prince still governed for Rome until Zenobia broke away (see HOLDS)
  { name: 'Palmyrene Empire', to: 'Roman Empire', from: 261, until: 270 },
  // Aurelian won Gaul and Britain back in 274
  { name: 'Gallic Empire', to: 'Roman Empire', from: 274.5, until: 283 },
  { name: 'Macedonian Empire', to: 'Kingdom of Macedon', from: bc(675), until: bc(336) },
  {
    name: 'Carthage',
    to: 'Greek City-States',
    from: bc(210),
    until: bc(206),
    within: [21, 36, 24, 39],
  },
  // Bactria, filed under Kashmir
  {
    name: 'Karkota Dynasty',
    to: 'Western Göktürks',
    from: 592,
    until: 644,
    within: [64, 35, 73, 39],
  },
  // Syria was still the Ayyubids', and Constantinople Byzantine again from 1261
  { name: 'Mamluk Sultanate', to: 'Ayyubid Sultanate', from: 1241, until: 1250 },
  {
    name: 'Latin Empire',
    to: 'Byzantine Empire',
    from: 1261,
    until: 1279,
    within: [26, 40, 30, 42],
  },
  // Bavaria and Saxony as electorates, Saxony's elector being Poland's king
  { name: 'Duchy of Bavaria', to: 'Electorate of Bavaria', from: '1623-02-25', until: 1806 },
  {
    name: 'Polish-Lithuanian Commonwealth',
    to: 'Electorate of Saxony',
    from: 1700,
    until: 1763,
    within: [9, 50, 15.5, 52.4],
  },
  // The occupation zones of Germany, filed under the occupying powers
  {
    name: 'British Empire',
    to: 'British Occupation Zone',
    from: 1945,
    until: 1947,
    within: [5.5, 47, 15, 55.5],
  },
  {
    name: 'United States of America',
    to: 'American Occupation Zone',
    from: 1945,
    until: 1947,
    within: [5.5, 47, 15, 55.5],
  },
  {
    name: 'United States of America',
    to: 'Bizone',
    from: 1947,
    until: 1950,
    within: [5.5, 47, 15, 55.5],
  },
  // Denmark and Norway, filed under their Vikings
  {
    name: 'Viking settlements',
    to: 'Kingdom of Denmark',
    from: 1046,
    until: 1056,
    within: [7.5, 54, 15.5, 57.9],
  },
  {
    name: 'Viking settlements',
    to: 'Old Kingdom of Norway',
    from: 1046,
    until: 1056,
    within: [4, 58, 31, 72],
  },
  // China: the south after 220 was Wu's; the Jin court had moved there by 317
  { name: 'Han Dynasty', to: 'Eastern Wu', from: 222, until: 238 },
  { name: 'Western Jin', to: 'Eastern Jin', from: 317, until: 426 },
  // The whole Frankish kingdom, filed under one of its parts
  { name: 'Aquitaine', to: 'Kingdom of the Franks', from: 661, until: 674 },
  // Charles V's Austria was his brother Ferdinand's
  {
    name: 'Kingdom of Spain',
    to: 'Habsburg Monarchy',
    from: 1529,
    until: 1556,
    within: [13, 45, 18, 52],
  },
  // Brazil stayed Portuguese under the Spanish kings
  {
    name: 'Spanish Empire',
    to: 'Portuguese Empire',
    from: 1582,
    until: 1640,
    within: [-60, -30, -34, 3],
  },
  // Cliopatria leaves the Boulonnais (its only County of Auvergne after 1440)
  // to its counts, the La Tour d'Auvergne, until 1502. The Treaty of Arras
  // (1435) made it a fief of the Duke of Burgundy, and Louis XI annexed it to
  // the royal domain in February 1477, giving the count the Lauragais for it.
  { name: 'County of Auvergne', to: 'Duchy of Burgundy', from: 1440, until: 1477 },
  { name: 'County of Auvergne', to: 'Kingdom of France', from: 1477, until: 1502 },
  { name: 'Tokugawa Shogunate', to: 'Warring States Japan', from: 1600, until: '1603-03-24' },
  // Britain and Ireland
  {
    name: 'Kingdom of Scotland',
    to: 'Kingdom of England',
    from: 1552,
    until: 1609,
    within: [-8, 54, -5.5, 55.4],
  },
  { name: 'Commonwealth of England', to: 'Parliamentarians', from: 1645, until: '1649-05-29' },
  // Calais, French again since 1558
  {
    name: 'Kingdom of England',
    to: 'Kingdom of France',
    from: 1558,
    until: 1579,
    within: [1, 50, 3, 51.5],
  },
  // Italy: Naples and Sicily under Charles of Bourbon, and Tuscany under the house of Lorraine
  {
    name: 'Kingdom of Spain',
    to: 'Kingdom of Naples',
    from: '1735-07-03',
    until: 1762,
    within: [12, 36, 19, 43],
  },
  {
    name: 'Grand Duchy of Tuscany',
    to: 'Duchy of Lucca',
    from: 1815,
    until: 1848,
    within: [9.9, 43.8, 10.6, 44.3],
  },
  ...(
    [
      ['Habsburg Monarchy', 1738, 1799],
      ['Habsburg Monarchy', 1800, 1803],
      ['Austrian Empire', 1814, 1848],
      ['Austrian Empire', 1849, 1859],
    ] as const
  ).map(([name, from, until]): Rename => ({
    name,
    to: 'Grand Duchy of Tuscany',
    from,
    until,
    within: [9.7, 42.2, 12.4, 43.9],
  })),
  {
    name: 'Netherlands',
    to: 'Luxembourg',
    from: 1840,
    until: 1890,
    within: [5.7, 49.4, 6.6, 50.2],
  },
  {
    name: 'British Colonial Empire',
    to: 'English Colonial Empire',
    from: 1706,
    until: '1707-05-12',
  },
  {
    name: 'English Colonial Empire',
    to: 'British Colonial Empire',
    from: '1707-05-12',
    until: 1780,
  },
  // France: the July Monarchy, and what of it Cliopatria files under Berg and New Caledonia
  { name: 'Grand Duchy of Berg', to: 'First French Empire', from: 1814, until: 1815 },
  { name: 'Grand Duchy of Berg', to: 'Kingdom of Prussia', from: 1815, until: 1828 },
  { name: 'Bourbon Kingdom of France', to: 'July Monarchy', from: '1830-08-09', until: 1848 },
  {
    name: 'New Caledonia',
    to: 'French Cochinchina',
    from: 1859,
    until: 1860,
    within: [104, 8, 108, 13],
  },
  { name: 'New Caledonia', to: 'French India', from: 1856, until: 1860, within: [74, 10, 89, 23] },
  {
    name: 'French Indochina',
    to: 'French Cochinchina',
    from: 1860,
    until: 1866,
    within: [104, 8, 108, 13],
  },
  {
    name: 'French Indochina',
    to: 'French India',
    from: 1860,
    until: '1954-11-01',
    within: [74, 10, 89, 23],
  },
  {
    name: 'French Indochina',
    to: 'Republic of India',
    from: '1954-11-01',
    until: 1956,
    within: [74, 10, 89, 23],
  },
  {
    name: 'French Indochina',
    to: 'New Caledonia',
    from: 1860,
    until: 1956,
    within: [163, -23, 169, -19],
  },
  {
    name: 'French Indochina',
    to: 'Réunion',
    from: 1860,
    until: 1956,
    within: [54, -22, 57, -20],
  },
  { name: 'New Caledonia', to: 'Réunion', from: 1856, until: 1860, within: [54, -22, 57, -20] },
  {
    name: 'French Fourth Republic',
    to: 'Provisional Government of the French Republic',
    from: 1945,
    until: '1946-10-27',
  },
  { name: 'Batavian Republic', to: 'Kingdom of Holland', from: '1806-06-05', until: '1810-07-09' },
  { name: 'Batavian Republic', to: 'First French Empire', from: '1810-07-09', until: 1811 },
  // Western Germany, 1806–1866. Cliopatria's Nassau is Berg's land and Prussia's, half a
  // degree west of Nassau (drawn in HOLDS)…
  // Hanover, an electorate until 1814, occupied by France from the Convention of Artlenburg
  { name: 'Kingdom of Hanover', to: 'Electorate of Hanover', from: 1803, until: '1803-07-05' },
  { name: 'Kingdom of Hanover', to: 'French Consulate', from: '1803-07-05', until: '1804-05-18' },
  { name: 'Kingdom of Hanover', to: 'First French Empire', from: '1804-05-18', until: 1805 },
  { name: 'Duchy of Nassau', to: 'Grand Duchy of Berg', from: 1806, until: 1814 },
  { name: 'Duchy of Nassau', to: 'Kingdom of Prussia', from: 1814, until: 1866 },
  // …its Berg is Ansbach (Bavaria's from 1806), Starkenburg (Hesse's), and Fulda, Hanau and
  // Erfurt, which France held until Dalberg's Grand Duchy of Frankfurt took the first two
  {
    name: 'Grand Duchy of Berg',
    to: 'Kingdom of Bavaria',
    from: 1806,
    until: 1811,
    within: [10.1, 49.4, 10.8, 49.8],
  },
  {
    name: 'Grand Duchy of Berg',
    to: 'Grand Duchy of Hesse',
    from: 1806,
    until: 1807,
    within: [8.2, 49.8, 8.65, 50.06],
  },
  {
    name: 'Grand Duchy of Berg',
    to: 'First French Empire',
    from: 1806,
    until: 1811,
    within: [8, 49.4, 12, 51.3],
  },
  // …its Würzburg is Dalberg's Aschaffenburg and then his Grand Duchy of Frankfurt, and its
  // Principality of Regensburg is the Grand Duchy of Würzburg, which went to Bavaria in June 1814
  {
    name: 'Grand Duchy of Würzburg',
    to: 'Grand Duchy of Frankfurt',
    from: '1810-02-16',
    until: 1814,
  },
  { name: 'Grand Duchy of Würzburg', to: 'Kingdom of Bavaria', from: 1814, until: 1815 },
  {
    name: 'Grand Duchy of Würzburg',
    to: 'Principality of Aschaffenburg',
    from: 1806,
    until: '1810-02-16',
  },
  { name: 'Principality of Regensberg', to: 'Grand Duchy of Würzburg', from: 1806, until: 1814 },
  // …its Frankfurt is Mainz, Hesse's from 1816; and a corner of the Palatinate is filed under
  // Greece, and Saxe-Coburg's Lichtenberg (sold to Prussia in 1834) under Saxe-Altenburg
  { name: 'Free City of Frankfurt', to: 'Grand Duchy of Hesse', from: 1820, until: 1866 },
  // …and Hesse-Kassel's Schmalkalden, annexed by Prussia with the rest of the electorate
  {
    name: 'Electorate of Hesse',
    to: 'Kingdom of Prussia',
    from: '1866-09-20',
    until: '1867-07-01',
  },
  {
    name: 'Electorate of Hesse',
    to: 'North German Confederation',
    from: '1867-07-01',
    until: 1868,
  },
  {
    name: 'First Hellenic Republic',
    to: 'Kingdom of Bavaria',
    from: 1822,
    until: 1834,
    within: [7.4, 49.5, 7.7, 49.7],
  },
  {
    name: 'Kingdom of Greece',
    to: 'Kingdom of Bavaria',
    from: 1834,
    until: 1866,
    within: [7.4, 49.5, 7.7, 49.7],
  },
  {
    name: 'Saxe-Altenburg',
    to: 'Principality of Lichtenberg',
    from: 1828,
    until: 1834,
    within: [7, 49.3, 7.7, 49.8],
  },
  // Prussia, filed under the leagues it belonged to
  { name: 'Brandenburg-Prussia', to: 'Kingdom of Prussia', from: '1701-01-18', until: 1721 },
  { name: 'Confederation of the Rhine', to: 'Kingdom of Prussia', from: 1809, until: 1815 },
  { name: 'German Confederation', to: 'Kingdom of Prussia', from: 1815, until: '1867-07-01' },
  {
    name: 'German Confederation',
    to: 'North German Confederation',
    from: '1867-07-01',
    until: 1868,
  },
  // The Spanish Civil War: Spain's African lands rose with the army in July 1936,
  // Spanish Guinea's island in September and its mainland in October, and the
  // north fell with Gijón on 21 October 1937 (Bilbao and Santander that summer);
  // Cliopatria has them all the Republic's until its next map
  {
    name: 'Second Spanish Republic',
    to: 'Spanish Nationalists',
    from: '1936-07-18',
    until: 1939,
    within: [-19, 20, 0, 36],
  },
  {
    name: 'Second Spanish Republic',
    to: 'Spanish Nationalists',
    from: '1936-09-19',
    until: 1939,
    within: [8, 3, 9.2, 4],
  },
  {
    name: 'Second Spanish Republic',
    to: 'Spanish Nationalists',
    from: '1936-10-14',
    until: 1939,
    within: [9, 0.9, 11.5, 2.3],
  },
  {
    name: 'Second Spanish Republic',
    to: 'Spanish Nationalists',
    from: '1937-10-21',
    until: 1938,
    within: [-8, 42.7, -1.7, 43.9],
  },
  // …and Franco's side until the war ended, as before it
  { name: 'Francoist Spain', to: 'Spanish Nationalists', from: 1939, until: '1939-04-01' },
  // Cliopatria's Monaco sits inland and then at Antibes, and in 1848 its shape is the Ottomans':
  // given to their neighbours (Monaco itself is held below)
  { name: 'Principality of Monaco', to: 'House of Savoy', from: 1642, until: 1721 },
  { name: 'Principality of Monaco', to: 'Kingdom of Sardinia', from: 1721, until: 1794 },
  { name: 'Principality of Monaco', to: 'Kingdom of Sardinia', from: 1814, until: 1815 },
  { name: 'Kingdom of Monaco', to: 'Kingdom of Sardinia', from: 1815, until: 1848 },
  {
    name: 'Ottoman Empire',
    to: 'Kingdom of Sardinia',
    from: 1848,
    until: 1853,
    within: [7.1, 43.6, 7.7, 44.0],
  },
  { name: 'Kingdom of Monaco', to: 'July Monarchy', from: 1848, until: '1848-02-24' },
  {
    name: 'Kingdom of Monaco',
    to: 'French Second Republic',
    from: '1848-02-24',
    until: '1852-12-02',
  },
  {
    name: 'Kingdom of Monaco',
    to: 'Second French Empire',
    from: '1852-12-02',
    until: '1870-09-04',
  },
  { name: 'Kingdom of Monaco', to: 'French Third Republic', from: '1870-09-04', until: 1940 },
  {
    name: 'Principality of Monaco',
    to: 'Provisional Government of the French Republic',
    from: 1945,
    until: '1946-10-27',
  },
  {
    name: 'Principality of Monaco',
    to: 'French Fourth Republic',
    from: '1946-10-27',
    until: '1958-10-04',
  },
  { name: 'Principality of Monaco', to: 'French Fifth Republic', from: '1958-10-04', until: 2025 },
  // …and its San Marino, twenty kilometres south-east of the real one (held below)
  { name: 'Republic of San Marino', to: 'Papal States', from: 1797, until: 1798 },
  {
    name: 'Republic of San Marino',
    to: 'Revolutionary Roman Republic',
    from: 1798,
    until: 1800,
  },
  // Portugal kept its own empire under the Spanish kings, in Asia as in Brazil
  {
    name: 'Spanish Empire',
    to: 'Portuguese Colonies',
    from: 1582,
    until: 1640,
    within: [25, -30, 115, 35],
  },
  // Danzig became a free city when the Treaty of Versailles came into force; Memel was never
  // part of it, but run by France for the Allies until Lithuania took it in January 1923
  {
    name: 'Free City of Danzig',
    to: 'Weimar Republic',
    from: 1919,
    until: '1920-01-10',
    within: [18, 53.9, 19.6, 54.8],
  },
  {
    name: 'Free City of Danzig',
    to: 'Weimar Republic',
    from: 1919,
    until: '1920-02-15',
    within: [20.5, 54.9, 22.5, 56.5],
  },
  {
    name: 'Free City of Danzig',
    to: 'Klaipėda Region',
    from: '1920-02-15',
    until: '1923-01-15',
    within: [20.5, 54.9, 22.5, 56.5],
  },
  {
    name: 'Free City of Danzig',
    to: 'Republic of Lithuania',
    from: '1923-01-15',
    until: 1924,
    within: [20.5, 54.9, 22.5, 56.5],
  },
  // Libya stayed Italian while the Afrika Korps fought there
  {
    name: 'Nazi Germany',
    to: 'Italian Africa',
    from: 1941,
    until: 1943,
    within: [9.5, 19, 25.5, 34],
  },
  // Eastern Europe
  { name: 'Russian Republic', to: 'Soviet Russia', from: '1917-11-07', until: 1920 },
  { name: 'Republics of the Soviet Union', to: 'Soviet Russia', from: 1920, until: 1922 },
  {
    name: 'Union of Soviet Socialist Republics',
    to: 'Soviet Russia',
    from: 1922,
    until: '1922-12-30',
  },
  {
    name: 'Kingdom of Yugoslavia',
    to: 'Kingdom of Serbs, Croats and Slovenes',
    from: 1919,
    until: '1929-10-03',
  },
  { name: 'Republic of Poland', to: "Polish People's Republic", from: 1953, until: '1989-12-31' },
  {
    name: 'Hungarian Nationalists',
    to: "Hungarian People's Republic",
    from: 1956,
    until: '1956-10-23',
  },
  {
    name: 'Hungarian Nationalists',
    to: 'Hungarian Revolution',
    from: '1956-10-23',
    until: '1956-11-04',
  },
  {
    name: 'Hungarian Nationalists',
    to: "Hungarian People's Republic",
    from: '1956-11-04',
    until: 1958,
  },
  {
    name: 'Serbia-Montenegro',
    to: 'Federal Republic of Yugoslavia',
    from: 1992,
    until: '2003-02-04',
  },
  { name: 'Kosovo', to: 'Federal Republic of Yugoslavia', from: 2000, until: '2003-02-04' },
  { name: 'Kosovo', to: 'Serbia-Montenegro', from: '2003-02-04', until: '2006-06-05' },
  { name: 'Kosovo', to: 'Republic of Serbia', from: '2006-06-05', until: '2008-02-17' },
  {
    name: 'Turkish Republic of Northern Cyprus',
    to: 'Turkish Federated State of Cyprus',
    from: 1976,
    until: '1983-11-15',
  },
  {
    name: 'British Empire',
    to: 'Occupied Constantinople',
    from: 1919,
    until: 1924,
    within: [25.5, 39.5, 31, 41.8],
  },
  {
    name: 'Ottoman Empire',
    to: 'Government of the Grand National Assembly',
    from: '1922-11-01',
    until: '1923-10-29',
  },
  // The Middle East
  { name: 'Bahrain', to: 'State of Bahrain', from: '1971-08-15', until: 1973 },
  { name: 'Kingdom of Bahrain', to: 'State of Bahrain', from: 1973, until: '2002-02-14' },
  {
    name: 'Iraqi Republic',
    to: 'Coalition Provisional Authority',
    from: '2003-04-09',
    until: '2004-06-28',
  },
  { name: 'Iraqi Republic', to: 'Republic of Iraq', from: '2004-06-28', until: 2006 },
  {
    name: 'Afghanistan Mujahideen',
    to: 'Islamic State of Afghanistan',
    from: '1992-04-28',
    until: 1996,
  },
  // Persia and the Dutch East Indies, swapped
  {
    name: 'Dutch East Indies',
    to: 'Qajar Dynasty',
    from: 1895,
    until: 1898,
    within: [43, 24, 64, 40],
  },
  {
    name: 'Qajar Dynasty',
    to: 'Dutch East Indies',
    from: 1895,
    until: 1898,
    within: [94, -12, 142, 8],
  },
  // South and east Asia
  {
    name: 'Danish India',
    to: 'British East India Company',
    from: 1757,
    until: 1846,
    within: [87.5, 22, 89, 23.2],
  },
  { name: 'Mughal Empire', to: 'British East India Company', from: '1857-09-21', until: 1859 },
  {
    name: 'British East India Company',
    to: 'British Ceylon',
    from: 1802,
    until: 1859,
    within: [79, 5, 82.5, 10],
  },
  { name: 'British Raj', to: 'British Ceylon', from: 1859, until: 1947, within: [79, 5, 82.5, 10] },
  { name: 'Republic of India', to: 'Dominion of India', from: 1947, until: '1950-01-26' },
  {
    name: 'Islamic Republic of Pakistan',
    to: 'Dominion of Pakistan',
    from: 1947,
    until: '1956-03-23',
  },
  { name: 'Sri Lanka', to: 'Dominion of Ceylon', from: 1948, until: '1972-05-22' },
  {
    name: 'Southern Ming',
    to: 'Three Feudatories',
    from: 1673,
    until: 1683,
    within: [97, 18, 119, 35],
  },
  { name: 'Kuomintang', to: 'Republic of China', from: 1917, until: 1930 },
  { name: 'Anti-Kuomintang Coalition', to: 'Republic of China', from: 1931, until: 1932 },
  { name: 'Kingdom of Cambodia', to: 'Khmer Republic', from: '1970-10-09', until: 1976 },
  { name: 'Kingdom of Thailand', to: 'Siam', from: 1932, until: '1939-06-24' },
  {
    name: 'British Colonial Empire',
    to: "People's Republic of China",
    from: '1997-07-01',
    until: 2000,
    within: [113.7, 22, 114.6, 22.8],
  },
  // Africa: colonies filed under others
  {
    name: 'Dutch Cape Colony',
    to: 'Dutch West India Company',
    from: 1653,
    until: 1677,
    within: [-20, 10, -10, 18],
  },
  {
    name: 'British Cape Colony',
    to: 'British West Africa',
    from: 1797,
    until: 1885,
    within: [-20, 5, -8, 18],
  },
  {
    name: 'Dutch Gold Coast',
    to: 'Lagos Colony',
    from: 1861,
    until: 1873,
    within: [2.5, 6, 5, 7.5],
  },
  {
    name: 'British Gold Coast',
    to: 'Colonial Nigeria',
    from: 1873,
    until: 1961,
    within: [2.5, 4, 14.5, 14.5],
  },
  { name: 'East Africa Protectorate', to: 'British Africa', from: 1961, until: 1973 },
  { name: 'Belgian Congo', to: 'Congo Free State', from: 1890, until: '1908-11-15' },
  { name: 'Nazi Germany', to: 'Italian Africa', from: 1941, until: 1944, within: [9, 19, 26, 34] },
  { name: "People's Republic of Zanzibar", to: 'Tanzania', from: '1964-04-26', until: 1967 },
  { name: 'Ethiopia', to: 'Ethiopian Empire', from: 1942, until: '1974-09-12' },
  { name: 'Tanzania', to: 'Tanganyika', from: 1961, until: '1964-04-26' },
  { name: 'Burkina Faso', to: 'Upper Volta', from: 1961, until: '1984-08-04' },
  { name: 'Republic of Benin', to: 'Republic of Dahomey', from: 1961, until: '1975-11-30' },
  { name: 'Eswatini', to: 'Swaziland', from: 1969, until: '2018-04-19' },
  // The Americas
  {
    name: 'New Netherland',
    to: 'Dutch Brazil',
    from: 1632,
    until: '1654-01-28',
    within: [-45, -14, -34, 2],
  },
  {
    name: 'New Netherland',
    to: 'Portuguese Empire',
    from: '1654-01-28',
    until: 1659,
    within: [-45, -14, -34, 2],
  },
  {
    name: 'New Netherland',
    to: 'Dutch Republic',
    from: 1622,
    until: 1670,
    within: [-62, 0, -50, 9],
  },
  {
    name: 'Dutch East Indies',
    to: 'Batavian Republic',
    from: 1803,
    until: 1805,
    within: [-75, 0, -50, 20],
  },
  {
    name: 'Netherlands Antilles',
    to: 'Dutch Surinam',
    from: 1820,
    until: '1975-11-25',
    within: [-59, 1, -53, 7],
  },
  {
    name: 'French Louisiana',
    to: 'French Consulate',
    from: 1800,
    until: 1805,
    within: [-75, 2, -50, 21],
  },
  {
    name: 'Portuguese Empire',
    to: 'First French Empire',
    from: 1805,
    until: 1809,
    within: [-72.5, 17, -68, 20.2],
  },
  {
    name: 'California Republic',
    to: 'Centralist Republic of Mexico',
    from: 1846,
    until: '1846-06-14',
  },
  { name: 'California Republic', to: 'United States of America', from: '1846-07-09', until: 1848 },
  {
    name: "Kingdom of Hawaï'i",
    to: 'Provisional Government of Hawaii',
    from: '1893-01-17',
    until: '1894-07-04',
  },
  { name: "Kingdom of Hawaï'i", to: "Republic of Hawai'i", from: '1894-07-04', until: 1895 },
  ...(
    [
      ['Saint Vincent', 1969, '1979-10-27'],
      ['Antigua and Barbuda', 1967, '1981-11-01'],
      ['Saint Kitts', 1967, '1983-09-19'],
    ] as const
  ).map(([name, from, until]) => ({ name, to: 'West Indies Associated States', from, until })),
]

/** Ireland apart, the United Kingdom's Canadian land becomes Canada as each part joins. */
const CANADA: Rename[] = [
  // Ontario, Quebec, New Brunswick and Nova Scotia
  {
    name: 'British Colonial Empire',
    to: 'Canada',
    from: '1867-07-01',
    until: '1870-07-15',
    within: [-90, 41, -59.5, 52],
  },
  // …the North-West and Manitoba
  {
    name: 'British Colonial Empire',
    to: 'Canada',
    from: '1870-07-15',
    until: '1871-07-20',
    within: [-116, 41, -59.5, 84],
  },
  // …and British Columbia
  {
    name: 'British Colonial Empire',
    to: 'Canada',
    from: '1871-07-20',
    until: 1932,
    within: [-142, 41, -59.5, 84],
  },
  // …Prince Edward Island apart, until 1873
  {
    name: 'Canada',
    to: 'British Colonial Empire',
    from: '1867-07-01',
    until: '1873-07-01',
    within: [-64.6, 45.8, -61.8, 47.2],
  },
]

/** The slave states that seceded only after Fort Sumter, in outlines generous to the north. */
// prettier-ignore
const VIRGINIA: Area = { outline: [
  [-75, 36.55], [-81.68, 36.59], [-83.68, 36.6], [-82.5, 37.5], [-82.6, 38.5], [-81, 40.7], [-80, 40.7],
  [-77, 39.8], [-76, 38.2], [-75, 38.2], [-75, 36.55],
] }
// prettier-ignore
const NORTH_CAROLINA: Area = { outline: [
  [-75, 36.55], [-81.68, 36.59], [-82.1, 36.1], [-82.6, 36], [-83.1, 35.77], [-83.5, 35.56], [-84, 35.47],
  [-84.32, 35], [-83.11, 35], [-82.4, 35.2], [-81.04, 35.15], [-80.93, 35.1], [-80.8, 34.82],
  [-79.67, 34.81], [-78.55, 33.85], [-77, 33.5], [-75, 35], [-75, 36.55],
] }
// prettier-ignore
const TENNESSEE: Area = { outline: [
  [-81.68, 36.59], [-83.68, 36.6], [-89.5, 36.6], [-89.7, 36], [-90.3, 35], [-84.32, 35], [-84, 35.47],
  [-83.5, 35.56], [-83.1, 35.77], [-82.6, 36], [-82.1, 36.1], [-81.68, 36.59],
] }
// prettier-ignore
const ARKANSAS: Area = { outline: [
  [-89.5, 36.6], [-94.62, 36.6], [-94.45, 33.64], [-94.04, 33.55], [-94.04, 33.02], [-91.17, 33], [-90.3, 35],
  [-89.7, 36], [-89.5, 36.6],
] }
const HOLDS: Hold[] = [
  // Qin took Zhao in 228 BCE, before Wei, and Jin took Wu in the spring of 280
  { shape: [['Wei', bc(230)]], as: 'Qin', from: bc(228), until: bc(222) },
  // …Hattusa fell about 1180 BCE, and princes of its royal house kept Carchemish (see TRIMS)
  { shape: [['Neo-Hittite states', bc(1120)]], from: bc(1180), until: bc(1150) },
  // The outlines of the ancient world are rough, and leave capitals out of their own states
  { shape: box(33, 39.2, 37, 41), as: 'Hittites', from: bc(1300), until: bc(1180) },
  { shape: box(106.5, 33.8, 110.2, 35.6), as: 'Qin', from: bc(404), until: bc(221) },
  { shape: box(113.6, 36.1, 115.6, 37.6), as: 'State of Zhao', from: bc(404), until: bc(228) },
  { shape: box(113.6, 36.1, 115.6, 37.6), as: 'Qin', from: bc(228), until: bc(221) },
  { shape: box(114, 34.4, 115, 35.6), as: 'Wei', from: bc(404), until: bc(225) },
  { shape: box(114, 34.4, 115, 35.6), as: 'Qin', from: bc(225), until: bc(221) },
  { shape: box(112.8, 33.7, 114, 34.7), as: 'Han', from: bc(375), until: bc(230) },
  { shape: box(112.8, 33.7, 114, 34.7), as: 'Qin', from: bc(230), until: bc(221) },
  { shape: box(115.7, 39.2, 117.5, 40.4), as: 'Yan', from: bc(404), until: bc(226) },
  { shape: box(115.7, 39.2, 117.5, 40.4), as: 'Qin', from: bc(226), until: bc(221) },
  { shape: box(110.5, 29.5, 112.9, 32), as: 'Qin', from: bc(278), until: bc(221) },
  // Qi fell in 221 BCE, which made the king of Qin emperor; the far south was taken by 214
  { shape: [['Qi', bc(230)]], as: 'Qin Dynasty', from: bc(221), until: bc(218) },
  { shape: box(115.5, 36.3, 116.4, 37), as: 'Qin Dynasty', from: bc(221), until: bc(218) }, // a sliver of Qi left over
  { shape: [['Qin Dynasty', bc(209)]], from: bc(214), until: bc(209) },
  // …Wu held the middle Yangtze and the far south when the Han fell
  { shape: [['Eastern Wu', 250]], from: 220, until: 222 },
  { shape: [['Western Jin', 285]], from: 280.3, until: 283 },
  // India: Vijayanagara, whose outline Cliopatria spoils after 1533 so that its governors at Madurai
  // seem to hold all of it, and Bengal, independent again from 1554 until Akbar's generals took it
  { shape: [['Vijayanagara Empire', 1530]], from: 1534, until: 1572 },
  { shape: [['Sultanate of Bengal', 1530]], from: 1554, until: '1576-07-22' },
  // Hispaniola: the Spanish east under Toussaint Louverture, then under the French army; Haiti
  // split in two from 1807 to 1820
  {
    shape: [['Spanish Empire', 1801]],
    as: 'Saint-Domingue',
    from: '1801-01-26',
    until: '1802-02-20',
    only: box(-71.9, 17.4, -68.2, 20.1),
  },
  {
    shape: [['Spanish Empire', 1801]],
    as: 'French Consulate',
    from: '1802-02-20',
    until: 1803,
    only: box(-71.9, 17.4, -68.2, 20.1),
  },
  {
    shape: [['Republic of Haiti', 1810]],
    as: 'Kingdom of Haiti',
    from: '1807-02-17',
    until: '1820-10-20',
    only: {
      outline: [
        [-73.6, 20.2],
        [-71.4, 20.2],
        [-71.4, 18.95],
        [-72.2, 18.95],
        [-72.75, 19.05],
        [-73.6, 19.4],
        [-73.6, 20.2],
      ],
    },
  },
  // Spanish America: Spain won back New Granada in 1816 and lost it at Boyacá; the insurgents of
  // Mexico held only scattered hills after Morelos was shot; Chile was free from Chacabuco on; Quito
  // fell at Pichincha; the viceroy held Peru's highlands until Ayacucho, and Upper Peru into 1825
  { shape: [['New Granada', 1817]], as: 'Spanish Empire', from: '1816-05-06', until: '1819-08-10' },
  { shape: [['Mexicans', 1817]], as: 'Spanish Empire', from: 1816, until: 1820 },
  { shape: [['Republic of Chile', 1820]], from: '1817-02-12', until: '1818-02-12' },
  { shape: [['Republic of Venezuela', 1811]], from: 1812, until: '1812-07-25' },
  { shape: [['Republic of Venezuela', 1814]], from: '1813-08-06', until: 1814 },
  {
    shape: [['Republic of Ecuador', 1835]],
    as: 'Spanish Empire',
    from: '1821-06-24',
    until: '1822-05-24',
  },
  { shape: [['Bolivia', 1826]], as: 'Spanish Empire', from: 1824, until: '1825-04-02' },
  {
    shape: [['Republic of Peru', 1828]],
    as: 'Spanish Empire',
    from: '1821-07-28',
    until: '1824-12-09',
    only: {
      outline: [
        [-76.1, -10.4],
        [-75.9, -12.3],
        [-75.2, -13.6],
        [-75.5, -15.6],
        [-74, -17],
        [-71.5, -19],
        [-69, -19],
        [-67.5, -10.4],
        [-76.1, -10.4],
      ],
    },
  },
  // The United States: Virginia, Arkansas, North Carolina and Tennessee seceded two to four months
  // after the Confederacy was formed
  ...(
    [
      [VIRGINIA, '1861-04-17'],
      [ARKANSAS, '1861-05-06'],
      [NORTH_CAROLINA, '1861-05-20'],
      [TENNESSEE, '1861-06-08'],
    ] as const
  ).map(([only, until]): Hold => ({
    shape: [['United States of America', 1860]],
    from: 1861,
    until,
    only,
  })),
  // The ancient world: Egypt until Actium's aftermath, and Italy after its last emperor
  { shape: [['Ptolemaic Kingdom', bc(36)]], from: bc(31), until: bc(30) },
  // …Mithridates' war with Rome: Asia Minor overrun early in 88, central Greece that autumn, which
  // Sulla won back in 86; the rest returned by the treaty of Dardanus. Cliopatria leaves it all
  // with Pontus from 87 to 77.
  {
    shape: [['Kingdom of Pontus', bc(87)]],
    from: month(88, 3),
    until: bc(87),
    only: ASIA_MINOR,
  },
  {
    shape: [['Kingdom of Pontus', bc(87)]],
    from: month(88, 10),
    until: bc(87),
    only: AEGEAN_GREECE,
  },
  {
    shape: [
      ['Roman Republic', bc(77)],
      ['Greek City-States', bc(91)],
    ],
    as: 'Roman Republic',
    from: month(86, 11),
    until: bc(77),
    only: AEGEAN_GREECE,
  },
  ...(['Roman Republic', 'Kingdom of Bithynia', 'Kingdom of Cappadocia', 'Galatia'] as const).map(
    (name): Hold => ({
      shape: [[name, bc(77)]],
      from: month(85, 9),
      until: bc(77),
      only: ASIA_MINOR,
    }),
  ),
  // …and Massalia, an ally until Caesar's army took it
  {
    shape: [['Roman Republic', bc(46)]],
    from: month(49, 10),
    until: bc(46),
    only: box(4, 42.8, 7.6, 44.2),
  },
  { shape: [['Twenty-sixth Dynasty of Egypt', bc(540)]], from: bc(530), until: bc(525) },
  { shape: [['Kingdom of Judah', bc(750)]], from: bc(700), until: bc(587) },
  { shape: ROME, as: 'Roman Kingdom', from: bc(753), until: bc(509) },
  { shape: ROME, as: 'Roman Republic', from: bc(509), until: bc(337) },
  // …Athens' league, and Philip's and Alexander's of all Greece but Sparta
  {
    shape: [
      ['Greek City-States', bc(366)],
      ['Second Athenian League', bc(366)],
    ],
    as: 'Delian League',
    from: bc(478),
    until: bc(404),
    only: AEGEAN,
  },
  {
    shape: [
      ['Greek City-States', bc(366)],
      ['Second Athenian League', bc(366)],
    ],
    as: 'Greek City-States',
    from: bc(403),
    until: bc(383),
    only: box(23.3, 37.6, 24.2, 38.3),
  },
  {
    shape: [
      ['Greek City-States', bc(350)],
      ['Peloponnesian League', bc(350)],
      ['Second Athenian League', bc(350)],
      ['Theban Hegemony', bc(366)],
    ],
    as: 'League of Corinth',
    from: bc(337),
    until: ALEXANDERS_DEATH,
    only: GREECE,
  },
  // …Egypt's last native dynasties, and Alexander's conquest of Persia
  {
    shape: [['Thirtieth Dynasty of Egypt', bc(383)]],
    as: 'Twenty-eighth Dynasty of Egypt',
    from: bc(404),
    until: bc(398),
  },
  {
    shape: [['Thirtieth Dynasty of Egypt', bc(383)]],
    as: 'Twenty-ninth Dynasty of Egypt',
    from: bc(398),
    until: bc(380),
  },
  {
    shape: [['Achaemenid Empire', bc(337)]],
    from: bc(343),
    until: bc(337),
    only: [['Thirtieth Dynasty of Egypt', bc(350)]],
  },
  // Philip's: Amphipolis, Olynthus and its league, then Thrace
  {
    shape: [['Macedonian Empire', bc(350)]],
    as: 'Kingdom of Macedon',
    from: bc(357),
    until: bc(350),
    only: box(23.4, 40.6, 25, 41.7),
  },
  {
    shape: [['Macedonian Empire', bc(337)]],
    as: 'Kingdom of Macedon',
    from: month(348, 9),
    until: bc(337),
    only: box(23, 39.8, 24.6, 40.8),
  },
  {
    shape: [['Macedonian Empire', bc(337)]],
    as: 'Kingdom of Macedon',
    from: bc(341),
    until: bc(337),
    only: [['Odrysian Kingdom', bc(350)]],
  },
  // Alexander's, campaign by campaign: after the Granicus…
  {
    shape: [['Macedonian Empire', bc(333)]],
    from: month(334, 9),
    until: bc(333),
    only: SATRAPIES.westernAnatolia,
  },
  // …after Issus
  {
    shape: [['Achaemenid Empire', bc(337)]],
    from: bc(333),
    until: month(333, 11),
    only: SATRAPIES.easternAnatolia,
  },
  // …the siege of Tyre, and Egypt
  {
    shape: [['Achaemenid Empire', bc(337)]],
    from: bc(333),
    until: month(332, 5),
    only: SATRAPIES.cyprus,
  },
  {
    shape: [['Ptolemaic Kingdom', bc(331)]],
    as: 'Macedonian Empire',
    from: month(332, 8),
    until: bc(331),
    only: SATRAPIES.levant,
  },
  {
    shape: [['Ptolemaic Kingdom', bc(331)]],
    as: 'Macedonian Empire',
    from: month(332, 12),
    until: bc(331),
    only: SATRAPIES.egypt,
  },
  // …after Gaugamela, and into Iran
  ...taken(month(331, 11), 'mesopotamia'),
  ...taken(month(330, 2), 'persis'),
  ...taken(month(330, 8), 'media'),
  ...taken(month(330, 11), 'areia'),
  ...taken(month(329, 2), 'arachosia'),
  ...taken(month(329, 5), 'bactria'),
  // …Sogdiana, in revolt until 327, and the lands beyond, on their own once Bessus was caught
  {
    shape: [['Achaemenid Empire', bc(333)]],
    as: 'Sogdia',
    from: month(329, 8),
    until: month(327, 5),
    only: SATRAPIES.sogdiana,
  },
  ...taken(month(327, 5), 'sogdiana'),
  {
    shape: [['Achaemenid Empire', bc(333)]],
    as: 'Gandhara',
    from: month(329, 8),
    until: bc(326),
    only: SATRAPIES.gandhara,
  },
  // …and the lower Indus
  {
    shape: [['Macedonian Empire', bc(323)]],
    from: month(325, 8),
    until: bc(323),
    only: SATRAPIES.sindh,
  },
  // His empire whole until he died, when Cliopatria has it divided all year
  {
    shape: [
      ['Ptolemaic Kingdom', bc(326)],
      ['Macedonian Empire', bc(326)],
      ['Macedonian Empire', bc(323)],
    ],
    as: 'Macedonian Empire',
    from: bc(323),
    until: ALEXANDERS_DEATH,
  },
  // …Regulus' army, beaten the year after it landed, and Antiochus', ordered out of Egypt
  { shape: [['Carthage', bc(264)]], from: bc(255), until: bc(247), within: [5, 30, 12, 38] },
  {
    shape: [['Ptolemaic Kingdom', bc(188)]],
    from: bc(168),
    until: bc(164),
    only: [['Seleucid Empire', bc(170)]],
  },
  { shape: [['Roman Empire', 51]], from: 43, until: 51, only: box(-3, 50.5, 1.6, 52.6) },
  // …Palmyra, whose prince governed the east for Rome until his widow Zenobia took Egypt late in
  // 270 and then broke away; Aurelian took the city in 272. Cliopatria has its empire from 261 to
  // 270.
  { shape: [['Palmyrene Empire', 262]], from: 270.8, until: 272.6 },
  // …the Visigoths, who invaded Italy in 401 and were driven out the next year, held Rome for three
  // days in 410, and were settled from Toulouse to the ocean in 418
  {
    shape: [['Western Roman Empire', 398]],
    from: 402,
    until: 407,
    only: box(6.5, 43.5, 14, 47.5),
  },
  { shape: [['Western Roman Empire', 398]], from: 407, until: 417, only: box(11, 41, 14.5, 43.3) },
  { shape: [['Visigothic Kingdom', 456]], from: 418.7, until: 455 },
  // …the Alans of Spain, crushed in 418, and the Vandals there, who crossed to Africa in 429
  {
    shape: [['Western Roman Empire', 398]],
    from: 418.7,
    until: 439,
    only: [['Alans', 418]],
  },
  {
    shape: [['Western Roman Empire', 398]],
    from: 429.4,
    until: 439,
    only: [['Vandals', 428]],
  },
  // …Sicily, raided from 440 but Roman by the treaty of 442, and Rome, which the Vandals sacked for
  // two weeks in 455
  {
    shape: [['Western Roman Empire', 430]],
    from: 441,
    until: 468,
    only: box(12.2, 36.4, 15.75, 38.4),
  },
  { shape: [['Western Roman Empire', 450]], from: 455, until: 459, only: box(11, 41, 14.5, 43.3) },
  {
    shape: [['Western Roman Empire', 470]],
    as: 'Kingdom of Odoacer',
    from: 476,
    until: 493,
    within: [6, 36, 22, 48],
  },
  { shape: [['Ostrogothic Kingdom', 500]], from: 493, until: 500 },
  // The Middle Ages
  { shape: [['Umayyad Caliphate', 718]], from: 712, until: 718, only: box(-10, 36, 0, 40.5) },
  { shape: [['Kingdom of England', 960]], from: 954, until: 960, only: [['Danelaw', 950]] },
  { shape: [['Kingdom of England', 1046]], from: 1042, until: 1046 },
  { shape: [['Great Jin', 1139]], from: 1127, until: 1139 },
  {
    shape: [['Kingdom of England', 1220]],
    from: 1217,
    until: 1220,
    only: [['Kingdom of France', 1217]],
  },
  { shape: [['Mamluk Sultanate', 1245]], as: 'Ayyubid Sultanate', from: 1250, until: 1260 },
  {
    shape: [['Mongol Empire', 1260]],
    as: 'Ilkhanate',
    from: 1258,
    until: 1260,
    only: [['Abbasid Caliphate', 1250]],
  },
  {
    shape: [['Kingdom of France', 1440]],
    from: '1436-04-22',
    until: 1440,
    only: box(1.5, 48, 3.5, 49.3),
  },
  { shape: [['Timurid Empire', 1470]], from: 1475, until: 1502, only: box(62, 36, 70.5, 41.5) },
  {
    shape: [['Kingdom of Hungary', 1487]],
    from: '1485-06-10',
    until: 1487,
    only: [['House of Habsburg', 1485]],
  },
  {
    shape: [['House of Habsburg', 1492]],
    from: 1490,
    until: 1492,
    only: [['Kingdom of Hungary', 1490]],
  },
  // Belgrade, Hungary's until Suleiman took it
  {
    shape: box(20.2, 44.65, 20.75, 44.95),
    as: 'Kingdom of Hungary',
    from: 1427,
    until: '1521-09-08',
  },
  { shape: [['Byzantine Empire', 1452]], from: 1453, until: '1453-06-07' },
  // …with the city itself, which Cliopatria's Byzantine outline leaves out
  {
    shape: box(28.92, 41.0, 28.985, 41.03),
    as: 'Byzantine Empire',
    from: 1453,
    until: '1453-06-07',
  },
  { shape: [['Aztec Triple Alliance', 1520]], from: 1521, until: '1521-08-23' },
  { shape: [['Qing Dynasty', 1645]], from: '1644-06-06', until: 1645 },
  { shape: [['Iberian Union', 1639]], from: 1640, until: '1640-12-01' },
  {
    shape: [['Habsburg Monarchy', 1760]],
    as: 'Grand Duchy of Tuscany',
    from: '1737-07-09',
    until: 1748,
    within: [9.7, 42.2, 12.4, 44.4],
  },
  // Vienna, besieged but never taken, and Buda, lost in 1541 and won back in 1686
  {
    shape: [['Kingdom of Spain', 1534]],
    as: 'Habsburg Monarchy',
    from: 1529,
    until: 1534,
    within: [13, 45, 18, 52],
  },
  {
    shape: [['Ottoman Empire', 1547]],
    from: '1541-09-08',
    until: 1547,
    only: [['Kingdom of Hungary', 1546]],
  },
  { shape: [['Habsburg Monarchy', 1682]], from: 1683, until: '1686-09-02' },
  { shape: [['Habsburg Monarchy', 1687]], from: '1686-09-02', until: 1687 },
  {
    shape: [['Ottoman Empire', 1741]],
    from: '1739-09-18',
    until: 1741,
    only: [['Habsburg Monarchy', 1740]],
  },
  // Bohemia, occupied for two months in 1744
  {
    shape: [['Habsburg Monarchy', 1748]],
    from: 1744,
    until: 1748,
    only: [['Kingdom of Prussia', 1744]],
  },
  // Malta under the Knights
  {
    shape: [['British Empire', 1803]],
    as: 'Hospitaller Malta',
    from: '1530-11-05',
    until: '1798-06-12',
    within: [14, 35.5, 14.8, 36.2],
  },
  {
    shape: [['British Empire', 1803]],
    as: 'French Directory',
    from: '1798-06-12',
    until: 1799,
    within: [14, 35.5, 14.8, 36.2],
  },
  {
    shape: [['British Empire', 1803]],
    from: 1947,
    until: 1948,
    within: [14, 35.5, 14.8, 36.2],
  },
  // Poland and its risings
  {
    shape: [['Polish-Lithuanian Commonwealth', 1600]],
    from: '1596-07-07',
    until: 1600,
    only: [['Nalyvaiko Uprising', 1595]],
  },
  { shape: [['Polish-Lithuanian Commonwealth', 1793]], from: 1794, until: '1795-10-24' },
  { shape: [['Russian Empire', 1828]], from: 1830, until: '1830-11-29', only: [['Poles', 1830]] },
  { shape: [['Russian Empire', 1834]], from: '1831-10-05', until: 1834, only: [['Poles', 1830]] },
  // Scotland stayed a kingdom of its own until 1707, but for the Commonwealth
  { shape: [['Kingdom of Scotland', 1550]], from: 1609, until: 1653 },
  { shape: [['Kingdom of Scotland', 1550]], from: '1660-06-08', until: '1707-05-12' },
  { shape: [['United Kingdom', 1921]], from: 1922, until: '1922-12-06' },

  // Napoleon's wars: Egypt, Milan, and Vienna's two short occupations
  {
    shape: [['French Directory', 1799]],
    from: '1798-07-24',
    until: 1799,
    within: [24, 20, 37, 33],
  },
  { shape: [['Ottoman Empire', 1803]], from: '1801-09-02', until: 1803, only: box(24, 20, 37, 33) },
  {
    shape: [['Italian Republic (Napoleonic)', 1803]],
    as: 'Cisalpine Republic',
    from: '1800-06-17',
    until: '1802-01-26',
  },
  { shape: [['Italian Republic (Napoleonic)', 1803]], from: '1802-01-26', until: 1803 },
  { shape: [['Habsburg Monarchy', 1804]], as: 'Austrian Empire', from: 1805, until: '1805-11-13' },
  { shape: [['Austrian Empire', 1808]], from: 1809, until: '1809-05-13' },
  { shape: [['Austrian Empire', 1811]], from: '1809-10-14', until: 1811 },

  // Germany from Tilsit to the German Empire: Prussia's own land, and states drawn late
  ...held(['Duchy of Warsaw', 'Kingdom of Westphalia'], 1809, '1807-07-09', 1809),
  {
    shape: [['Confederation of the Rhine', 1809]],
    as: 'Kingdom of Prussia',
    from: '1807-07-09',
    until: 1809,
  },
  { shape: [['Bourbon Kingdom of France', 1816]], from: '1814-04-06', until: 1815 },
  {
    shape: [['Bourbon Kingdom of France', 1816]],
    as: 'First French Empire',
    from: '1815-03-20',
    until: '1815-07-08',
  },
  {
    shape: [['Netherlands', 1815]],
    as: 'Sovereign Principality of the United Netherlands',
    from: '1814-07-31',
    until: '1815-03-16',
  },
  {
    shape: [['German Confederation', 1815]],
    as: 'Kingdom of Prussia',
    from: '1814-05-30',
    until: 1815,
  },
  {
    shape: [['Kingdom of Hanover', 1840]],
    as: 'Electorate of Hanover',
    from: '1813-11-04',
    until: '1814-10-12',
    only: HANOVER_CORE,
  },
  {
    shape: [['Kingdom of Hanover', 1840]],
    from: '1814-10-12',
    until: 1840,
    only: NOT_KASSEL,
  },
  ...held(
    ['Kingdom of Saxony', 'Schwarzburg-Rudolstadt', 'Saxe-Coburg and Gotha'],
    1820,
    '1815-06-09',
    1820,
  ),
  // The Rhineland under France: the north from the fall of Koblenz, the whole left bank from the
  // handing over of Mainz (Campo Formio); the Allies crossed the Rhine on 1 January 1814 and took
  // Cologne on the 14th, but Mainz held out until 4 May. Prussian officials ran the left bank
  // for the Allies; from 16 June its south was run by Austria and Bavaria together, until the
  // Palatinate went to Bavaria (1 May 1816) and Rhenish Hesse to Hesse-Darmstadt (8 July).
  ...french(LEFT_BANK_NORTH, '1794-10-23', '1797-12-30'),
  ...french(LEFT_BANK, '1797-12-30', '1814-01-14'),
  {
    shape: box(8.15, 49.93, 8.33, 50.05),
    as: 'First French Empire',
    from: '1814-01-14',
    until: '1814-05-04',
  },
  { shape: LEFT_BANK, as: 'Kingdom of Prussia', from: '1814-01-14', until: '1814-05-30' },
  { shape: MONT_TONNERRE, as: 'Kingdom of Prussia', from: '1814-05-30', until: '1814-06-16' },
  {
    shape: MONT_TONNERRE,
    as: 'Austro-Bavarian Joint Administration',
    from: '1814-06-16',
    until: '1816-05-01',
  },
  {
    shape: RHEINHESSEN,
    as: 'Austro-Bavarian Joint Administration',
    from: '1816-05-01',
    until: '1816-07-08',
  },
  // In 1805 Cliopatria draws France over Hesse-Darmstadt and Aschaffenburg, east of the Rhine
  {
    shape: MAIN_VALLEY,
    as: 'Holy Roman Empire Minor States',
    from: 1805,
    until: 1806,
    only: [['First French Empire', 1805]],
  },
  // Nassau, which Cliopatria draws half a degree west, from the Confederation of the Rhine to
  // Prussia's annexation; and Berg, which it leaves out in 1807 and 1808
  { shape: NASSAU_1806, as: 'Holy Roman Empire Minor States', from: 1806, until: '1806-07-12' },
  { shape: NASSAU_1806, as: 'Duchy of Nassau', from: '1806-07-12', until: '1815-06-09' },
  { shape: NASSAU, as: 'Duchy of Nassau', from: '1815-06-09', until: '1866-09-20' },
  { shape: NASSAU, as: 'Kingdom of Prussia', from: '1866-09-20', until: '1867-07-01' },
  { shape: NASSAU, as: 'North German Confederation', from: '1867-07-01', until: 1871 },
  {
    shape: [['Duchy of Nassau', 1806]],
    as: 'Grand Duchy of Berg',
    from: 1807,
    until: 1809,
    only: EAST_BANK_NORTH,
  },
  // Frankfurt: an imperial city, Dalberg's from the Confederation of the Rhine, his grand duchy's
  // capital from 1810, free again once the Allies took it late in 1813, and Prussian from 1866
  { shape: FRANKFURT, as: 'Holy Roman Empire Minor States', from: 1803, until: '1806-07-12' },
  { shape: FRANKFURT, as: 'Principality of Frankfurt', from: '1806-07-12', until: '1810-02-16' },
  { shape: FRANKFURT, as: 'Grand Duchy of Frankfurt', from: '1810-02-16', until: 1814 },
  { shape: FRANKFURT, as: 'Free City of Frankfurt', from: 1814, until: '1866-09-20' },
  // Hesse-Darmstadt east of the Rhine after Napoleon, Rhenish Hesse from 1816 (for which it gave
  // Prussia the Duchy of Westphalia), and Mainz after 1866 (Cliopatria gives it to Prussia)
  { shape: [['Grand Duchy of Hesse', 1820]], from: 1814, until: 1820, only: EAST_OF_RHINE },
  {
    shape: [['German Confederation', 1820]],
    as: 'Kingdom of Prussia',
    from: '1816-07-08',
    until: 1820,
    only: box(7.6, 51.0, 8.9, 51.75),
  },
  {
    shape: [
      ['Grand Duchy of Hesse', 1820],
      ['Free City of Frankfurt', 1820],
    ],
    as: 'Grand Duchy of Hesse',
    from: '1816-07-08',
    until: 1820,
    only: RHEINHESSEN,
  },
  {
    shape: [['Free City of Frankfurt', 1865]],
    as: 'Grand Duchy of Hesse',
    from: 1866,
    until: 1871,
  },
  // Hesse-Kassel, which Cliopatria's Hanover covers from 1709: a landgraviate, an electorate from
  // 1803, French from November 1806 until Westphalia, and the Elector back on 21 November 1813
  { shape: KASSEL, as: 'Holy Roman Empire Minor States', from: 1709, until: 1803 },
  { shape: KASSEL, as: 'Electorate of Hesse', from: 1803, until: '1806-11-01' },
  { shape: KASSEL, as: 'First French Empire', from: '1806-11-01', until: '1807-07-09' },
  { shape: KASSEL, as: 'Electorate of Hesse', from: '1813-11-21', until: '1866-09-20' },
  { shape: [['Electorate of Hesse', 1820]], from: '1813-11-21', until: 1820 },
  // Würzburg until Bavaria took it (3 June 1814), and Bavaria's Lower Franconia after
  {
    shape: [['Principality of Regensberg', 1813]],
    as: 'Grand Duchy of Würzburg',
    from: 1814,
    until: '1814-06-03',
  },
  {
    shape: [['Kingdom of Bavaria', 1820]],
    from: 1815,
    until: 1820,
    only: box(8.9, 49.5, 10.6, 50.6),
  },
  // The Palatinate, Bavarian from 1 May 1816: its strip along the Rhine, which Cliopatria gives
  // to Baden, and the years it leaves out
  { shape: PALATINATE_RHINE, as: 'Kingdom of Bavaria', from: '1816-05-01', until: 1871 },
  {
    shape: [['Kingdom of Bavaria', 1820]],
    from: '1816-05-01',
    until: 1820,
    within: [7, 48.9, 8.5, 49.8],
  },
  { shape: [['Kingdom of Bavaria', 1848]], from: 1849, until: 1853, within: [7, 48.9, 8.5, 49.8] },
  { shape: [['Kingdom of Bavaria', 1867]], from: 1870, until: 1871, within: [7, 48.9, 8.5, 49.8] },
  { shape: [['Netherlands', 1829]], from: 1830, until: '1830-10-04' },
  // …1848 and after: the Danube principalities, Hungary, and Italy's way to unity
  ...held(['Principality of Wallachia', 'Principality of Moldavia'], 1848, 1849, '1853-07-03'),
  {
    shape: [['Austrian Empire', 1848]],
    from: '1849-08-13',
    until: 1853,
    only: [['Hungarian Nationalists', 1849]],
  },
  {
    shape: [['Austrian Empire', 1849]],
    from: '1848-08-09',
    until: 1849,
    only: [['Kingdom of Sardinia', 1848]],
  },
  {
    shape: [['Austrian Empire', 1858]],
    from: 1859,
    until: '1859-06-08',
    only: [['Kingdom of Sardinia', 1859]],
  },
  {
    shape: [['Austrian Empire', 1858]],
    as: 'Grand Duchy of Tuscany',
    from: 1859,
    until: '1860-03-22',
    within: [9.7, 42.2, 12.4, 43.9],
  },
  { shape: [['Kingdom of the Two Sicilies', 1859]], from: 1860, until: '1860-05-30' },
  // …the war of 1866: what Prussia annexed that autumn, and Austria kept but for Venetia
  ...held(['Kingdom of Hanover', 'Electorate of Hesse'], 1865, 1866, '1866-09-20'),
  ...held(['Grand Duchy of Hesse', 'Kingdom of Saxony'], 1868, 1866, 1868),
  { shape: [['Austrian Empire', 1865]], from: 1866, until: '1866-10-12' },
  {
    shape: [['Austria-Hungary', 1868]],
    as: 'Austrian Empire',
    from: '1866-10-12',
    until: '1867-03-30',
  },
  { shape: [['Austria-Hungary', 1868]], from: '1867-03-30', until: 1868 },
  // …France's war of 1870, and Alsace
  {
    shape: [['Second French Empire', 1869]],
    from: 1870,
    until: '1870-09-04',
    within: [-5.5, 42, 9, 51.5],
  },
  { shape: [['French Third Republic', 1874]], from: 1871, until: 1874 },
  { shape: [['Kingdom of Italy', 1871]], from: '1870-09-20', until: 1871 },

  // The Balkans and Cyprus in 1877 and 1878
  {
    shape: [['Ottoman Empire', 1876]],
    from: 1877,
    until: '1878-01-04',
    only: [['Russian Empire', 1877]],
  },
  { shape: [['Austria-Hungary', 1880]], from: '1878-10-20', until: 1880 },
  { shape: [['Principality of Montenegro', 1885]], from: '1878-07-13', until: 1885 },
  {
    shape: [['British Empire', 1880]],
    from: '1878-07-12',
    until: 1880,
    within: [32, 34.4, 34.7, 35.8],
  },

  // The First World War and its aftermath
  {
    shape: [['Russian Empire', 1916]],
    from: 1917,
    until: '1917-09-03',
    only: [['German Empire', 1917]],
  },
  {
    shape: [['Kingdom of Romania', 1919]],
    from: '1918-04-09',
    until: '1918-12-01',
    only: [['Russian Empire', 1916]],
  },
  {
    shape: [['French Third Republic', 1919]],
    from: '1918-11-22',
    until: 1919,
    only: [['German Empire', 1913]],
  },
  {
    shape: [['Kingdom of Yugoslavia', 1919]],
    as: 'Kingdom of Serbs, Croats and Slovenes',
    from: '1918-12-01',
    until: 1919,
  },
  {
    shape: [
      ['Georgia', 1918],
      ['Armenia', 1918],
      ['Azerbaijan Democratic Republic', 1918],
    ],
    as: 'Transcaucasian Commissariat',
    from: '1917-11-28',
    until: '1918-05-26',
  },
  { shape: [['Azerbaijan Democratic Republic', 1919]], from: 1920, until: '1920-04-28' },
  { shape: [['Armenia', 1919]], from: 1920, until: '1920-12-02' },
  {
    shape: [['Union of Soviet Socialist Republics', 1922]],
    as: 'Soviet Russia',
    from: '1921-02-25',
    until: 1922,
    only: [['Georgia', 1921]],
  },
  {
    shape: [['Union of Soviet Socialist Republics', 1924]],
    as: 'Soviet Russia',
    from: '1922-10-25',
    until: '1922-12-30',
    only: [['Provisional Priamurye Government', 1922]],
  },
  {
    shape: [['Union of Soviet Socialist Republics', 1924]],
    from: '1922-12-30',
    until: 1924,
    only: [['Provisional Priamurye Government', 1922]],
  },
  {
    shape: [['Kingdom of Hungary', 1919]],
    as: 'First Hungarian Republic',
    from: '1918-11-16',
    until: '1920-03-01',
  },
  { shape: [['Denmark', 1917]], from: 1918, until: '1918-12-01' },
  { shape: [['United Kingdoms of Sweden and Norway', 1904]], from: 1905, until: '1905-06-07' },
  { shape: [['Denmark-Norway', 1813]], from: 1814, until: '1814-01-14' },
  { shape: [['United Kingdoms of Sweden and Norway', 1815]], from: '1814-11-04', until: 1815 },

  // The Spanish Civil War: the Republic's land in Spain until the war ended (its
  // African lands had gone over in 1936), and Madrid, which held out until 28 March
  // 1939, though Cliopatria's front line runs through its centre
  { shape: [['Second Spanish Republic', 1935]], from: 1936, until: '1936-07-18' },
  {
    shape: [['Second Spanish Republic', 1938]],
    from: 1939,
    until: '1939-04-01',
    within: [-10, 35.9, 5, 44],
  },
  {
    shape: box(-3.72, 40.38, -3.6, 40.5),
    as: 'Second Spanish Republic',
    from: 1938,
    until: '1939-03-28',
  },
  {
    shape: box(-3.72, 40.38, -3.6, 40.5),
    as: 'Spanish Nationalists',
    from: '1939-03-28',
    until: '1939-04-01',
  },

  // The Second World War in Europe
  { shape: [['Republic of Austria', 1937]], from: 1938, until: '1938-03-13' },
  { shape: [['Czechoslovakia', 1938]], from: 1939, until: '1939-03-15' },
  {
    shape: [['Nazi Germany', 1940]],
    from: '1939-10-06',
    until: 1940,
    only: [
      ['Second Polish Republic', 1939],
      ['Free City of Danzig', 1939],
    ],
  },
  {
    shape: [['Union of Soviet Socialist Republics', 1940]],
    from: '1939-09-28',
    until: 1940,
    only: [['Second Polish Republic', 1939]],
  },
  { shape: [['Denmark', 1939]], from: 1940, until: '1940-04-09' },
  { shape: [['Kingdom of Norway', 1939]], from: 1940, until: '1940-06-10' },
  { shape: [['Netherlands', 1939]], from: 1940, until: '1940-05-15' },
  { shape: [['Luxembourg', 1939]], from: 1940, until: '1940-05-10' },
  { shape: [['Kingdom of Belgium', 1939]], from: 1940, until: '1940-05-28' },
  { shape: [['French Third Republic', 1939]], from: 1940, until: '1940-06-22' },
  ...held(['Estonia', 'Republic of Latvia', 'Republic of Lithuania'], 1939, 1940, '1940-06-17'),
  { shape: [['Kingdom of Iceland', 1939]], from: 1940, until: '1944-06-17' },
  { shape: [['Republic of Iceland', 1946]], from: '1944-06-17', until: 1946 },
  {
    shape: [['Slovakia', 1992]],
    as: 'Slovak Republic',
    from: '1939-03-14',
    until: '1945-04-04',
    only: [['Nazi Germany', 1942]],
  },
  { shape: [['Kingdom of Hungary', 1943]], from: 1944, until: '1944-03-19' },
  // After Italy's armistice Germany took its north and centre (Rome on 10 September 1943) and
  // the land Italy had occupied, from Albania and Dalmatia to the Aegean and Nice.
  // The south stayed the Kingdom of Italy's: each hold keeps the record only where it says.
  ...ITALY_HELD_1943.flatMap(([from, held], i): Hold[] => {
    const until = ITALY_HELD_1943[i + 1]?.[0] ?? 1944
    return [
      { shape: [['Kingdom of Italy', 1943]], as: 'Nazi Germany', from, until, only: held },
      { shape: [['Kingdom of Italy', 1943]], from, until, only: italySouthOf(held) },
    ]
  }),
  // Then the front in Italy (Cliopatria has no Italy in 1944), and the beachhead at Anzio.
  ...ITALIAN_FRONT.flatMap(([from, line], i): Hold[] => {
    const until = ITALIAN_FRONT[i + 1]?.[0] ?? '1945-04-25'
    const ends: [number, number][] = [...line, [6, line[line.length - 1][1]]]
    return [
      {
        shape: [['Kingdom of Italy', 1945]],
        from,
        until,
        only: closed([[19, 36], ...ends, [6, 36]]),
      },
      {
        shape: [['Kingdom of Italy', 1945]],
        as: 'Nazi Germany',
        from,
        until,
        only: closed([...ends, [6, 48], [19, 48]]),
      },
    ]
  }),
  { shape: [['Kingdom of Italy', 1945]], from: '1944-01-22', until: '1944-06-05', only: ANZIO },
  // The Eastern Front, from the invasion of the Soviet Union to Courland's surrender
  ...EASTERN_FRONT,
  // Adjara stayed Ottoman until Russia took Batumi in 1878; Kars was Russian from its fall in
  // November 1877, and Armenian from the British handover in April 1919 to the Turkish attack
  { shape: [['Ottoman Empire', 1820]], from: 1829, until: '1878-08-28', only: ADJARA },
  { shape: [['Russian Empire', 1880]], from: '1877-11-18', until: 1880, only: KARS },
  { shape: [['Russian Empire', 1880]], from: '1878-08-28', until: 1880, only: BATUM_OBLAST },
  {
    shape: [['Ottoman Empire', 1919]],
    as: 'Armenia',
    from: '1919-04-19',
    until: '1920-10-30',
    only: KARS,
  },
  // Malacca: British until the Dutch came back in September 1818, Dutch until March 1825
  {
    shape: [['British Colonial Empire', 1810]],
    from: '1816-08-18',
    until: '1818-09-21',
    only: MALACCA,
  },
  { shape: [['Dutch East Indies', 1817]], from: 1824, until: '1825-03-01', only: MALACCA },
  // Bourbon (Réunion) taken by Britain in July 1810 and given back in 1815; Mauritius taken in
  // December 1810
  { shape: [['British Colonial Empire', 1811]], from: '1810-07-08', until: 1811, only: REUNION },
  { shape: [['French India', 1820]], from: 1815, until: 1820, only: REUNION },
  { shape: [['British Colonial Empire', 1811]], from: '1810-12-03', until: 1811, only: MAURITIUS },
  // The first British settlements in Australia and New Zealand, from their founding: Van Diemen's
  // Land (Risdon Cove), King George Sound, the Swan River Colony, Port Phillip, Adelaide, and
  // Auckland and Northland from the proclamation of sovereignty
  { shape: [['British Colonial Empire', 1840]], from: '1803-09-12', until: 1836, only: TASMANIA },
  {
    shape: [['British Colonial Empire', 1830]],
    from: '1826-12-25',
    until: 1828,
    only: KING_GEORGE_SOUND,
  },
  { shape: [['British Colonial Empire', 1890]], from: '1829-06-18', until: 1890, only: SWAN_RIVER },
  {
    shape: [['British Colonial Empire', 1850]],
    from: '1835-08-30',
    until: 1846,
    only: PORT_PHILLIP,
  },
  { shape: [['British Colonial Empire', 1840]], from: '1836-12-28', until: 1840, only: ADELAIDE },
  { shape: [['British Colonial Empire', 1853]], from: '1840-05-21', until: 1853, only: NORTHLAND },
  {
    shape: [['French Fourth Republic', 1945]],
    as: 'Provisional Government of the French Republic',
    from: '1944-08-25',
    until: 1945,
    only: [['French Third Republic', 1874]],
  },
  {
    shape: [['French Fourth Republic', 1945]],
    as: 'Provisional Government of the French Republic',
    from: '1944-11-23',
    until: 1945,
    within: [-5.5, 42, 9, 51.5],
  },
  {
    shape: [['Kingdom of Belgium', 1945]],
    from: '1944-09-03',
    until: 1945,
    within: [2, 49, 7, 52],
  },
  { shape: [['Luxembourg', 1945]], from: '1944-09-10', until: 1945 },
  { shape: [['Kingdom of Greece', 1945]], from: '1944-10-12', until: 1945 },
  {
    shape: [['Nazi Germany', 1944]],
    from: 1945,
    until: '1945-05-05',
    only: [
      ['Denmark', 1939],
      ['Netherlands', 1939],
      ['Kingdom of Norway', 1939],
    ],
  },
  {
    shape: [['Nazi Germany', 1944]],
    from: 1945,
    until: '1945-05-08',
    only: box(12, 48.5, 17.6, 51.2),
  },
  { shape: [['Nazi Germany', 1938]], from: 1945, until: '1945-05-08' },

  { shape: [['Second Republic of Austria', 1947]], from: '1945-04-27', until: 1947 },

  // Europe after 1945: states Cliopatria leaves under Soviet, British, American and French rule
  { shape: [['Czechoslovakia', 1953]], from: '1945-05-08', until: 1947 },
  { shape: [['Czechoslovakia', 1953]], from: 1969, until: 1993 },
  { shape: [['Republic of Poland', 1953]], from: '1945-06-28', until: '1952-07-22' },
  {
    shape: [['Republic of Poland', 1953]],
    as: "Polish People's Republic",
    from: '1952-07-22',
    until: 1953,
  },
  { shape: [['Hungary', 1947]], from: '1945-05-08', until: 1947 },
  { shape: [['Kingdom of Romania', 1947]], from: 1945, until: 1947 },
  {
    shape: [["People's Republic of Bulgaria", 1947]],
    as: 'Kingdom of Bulgaria',
    from: 1945,
    until: '1946-09-15',
  },
  { shape: [["People's Republic of Bulgaria", 1947]], from: '1946-09-15', until: 1947 },
  { shape: [['Kingdom of Italy', 1945]], from: 1946, until: '1946-06-18' },
  {
    shape: [
      ['German Democratic Republic', 1950],
      ['Union of Soviet Socialist Republics', 1950],
    ],
    as: 'Soviet Occupation Zone',
    from: '1945-06-05',
    until: '1949-10-07',
    only: [['German Democratic Republic', 1974]],
  },
  { shape: [['German Democratic Republic', 1974]], from: '1949-10-07', until: '1990-10-03' },
  {
    shape: [['Nazi Germany', 1937]],
    as: 'French Occupation Zone',
    from: '1945-07-10',
    until: '1949-05-23',
    only: [['French Fourth Republic', 1946]],
  },
  {
    // West Berlin, to about a kilometre: its sectors as Cliopatria draws them leave out most of it.
    shape: {
      outline: [
        [13.29, 52.66],
        [13.37, 52.62],
        [13.385, 52.575],
        [13.398, 52.555],
        [13.39, 52.537],
        [13.372, 52.526],
        [13.377, 52.509],
        [13.39, 52.5076],
        [13.415, 52.505],
        [13.427, 52.51],
        [13.446, 52.502],
        [13.45, 52.49],
        [13.475, 52.465],
        [13.53, 52.4],
        [13.43, 52.376],
        [13.4, 52.376],
        [13.36, 52.39],
        [13.3, 52.4],
        [13.2, 52.41],
        [13.09, 52.413],
        [13.12, 52.45],
        [13.12, 52.51],
        [13.13, 52.585],
        [13.21, 52.63],
        [13.29, 52.66],
      ],
    },
    as: 'West Berlin',
    from: '1945-07-04',
    until: '1990-10-03',
  },
  { shape: [['Federated Republic of Germany', 1991]], from: '1990-10-03', until: 1991 },
  { shape: [['Union of Soviet Socialist Republics', 1989]], from: 1990, until: '1990-03-11' },
  {
    shape: [['Bosnia and Herzegovina', 1992]],
    as: 'Socialist Federal Republic of Yugoslavia',
    from: 1992,
    until: '1992-03-03',
  },
  {
    shape: [['Serbia-Montenegro', 1992]],
    as: 'Socialist Federal Republic of Yugoslavia',
    from: 1992,
    until: '1992-04-27',
  },
  { shape: [['Serbia-Montenegro', 2000]], from: 2006, until: '2006-06-05' },

  {
    shape: [['Turkish Republic of Northern Cyprus', 1976]],
    as: 'Turkish Federated State of Cyprus',
    from: '1974-08-16',
    until: 1976,
  },

  // The Middle East: the mandates, and the wars over Sinai, Kuwait and Iraq
  {
    shape: [['Ottoman Empire', 1915]],
    from: 1916,
    until: '1916-06-10',
    only: [['Kingdom of Hejaz', 1916]],
  },
  {
    shape: [['Kingdom of Hejaz', 1917]],
    from: '1916-07-09',
    until: 1917,
    only: box(38, 20, 41.5, 24),
  },
  { shape: [['Ottoman Empire', 1917]], from: 1918, until: '1918-10-01' },
  {
    shape: [['British Africa', 1940]],
    as: 'Occupied Enemy Territory Administration',
    from: '1917-12-09',
    until: '1918-09-25',
    only: SOUTH_PALESTINE,
  },
  {
    shape: [['British Africa', 1940]],
    as: 'Occupied Enemy Territory Administration',
    from: '1918-09-25',
    until: '1920-04-25',
    only: PALESTINE,
  },
  {
    shape: [['British Africa', 1940]],
    as: 'Mandatory Palestine',
    from: '1920-04-25',
    until: '1948-05-14',
    only: PALESTINE,
  },
  {
    shape: [['British Africa', 1918]],
    as: 'Occupied Enemy Territory Administration',
    from: '1918-10-01',
    until: 1920,
    only: [['French Mandate for Syria and Lebanon', 1920]],
  },
  {
    shape: [['British Africa', 1919]],
    as: 'British Colonial Empire',
    from: 1919,
    until: 1920,
    only: [['Kingdom of Iraq', 1932]],
  },
  {
    shape: [['Kingdom of Hejaz', 1919]],
    as: 'Arab Kingdom of Syria',
    from: 1920,
    until: '1920-07-25',
    only: [['French Mandate for Syria and Lebanon', 1920]],
  },
  { shape: [['Second Syrian Republic', 1949]], from: '1948-05-14', until: 1949 },
  {
    shape: [['Kingdom of Greece', 1920]],
    from: '1919-05-15',
    until: 1920,
    only: [['Ottoman Empire', 1919]],
  },
  {
    shape: [['Republic of Turkey', 1924]],
    as: 'Government of the Grand National Assembly',
    from: '1922-11-01',
    until: '1923-10-29',
    only: [['Kingdom of Greece', 1922]],
  },
  { shape: [['Republic of Turkey', 1924]], from: '1923-10-29', until: 1924 },
  { shape: [['Third Saudi State', 1905]], from: '1902-01-15', until: 1905 },
  { shape: [['Kingdom of Hejaz', 1923]], from: 1924, until: '1924-10-13' },
  // Iran, occupied in the Second World War but still a state
  { shape: [['Pahlavi Dynasty', 1947]], from: 1942, until: 1947 },
  {
    shape: [['Kingdom of Jordan', 1947]],
    as: 'Emirate of Transjordan',
    from: '1921-04-11',
    until: '1946-05-25',
  },
  { shape: [['Kingdom of Jordan', 1947]], from: '1946-05-25', until: 1947 },
  {
    shape: [['Kingdom of Iraq', 1932]],
    as: 'Mandatory Iraq',
    from: '1920-04-25',
    until: '1932-10-03',
  },
  { shape: [['Kingdom of Iraq', 1947]], from: 1943, until: 1947 },
  { shape: [['French Mandate for Syria and Lebanon', 1945]], from: 1946, until: '1946-04-17' },
  ...held(
    ['Kingdom of Iraq', 'Kingdom of Jordan', 'Republic of Egypt', 'Second Syrian Republic'],
    1957,
    1958,
    '1958-02-14',
  ),
  ...held(['Republic of Egypt', 'Second Syrian Republic'], 1957, '1958-02-14', '1958-02-22'),
  { shape: [['Iraqi Republic', 1960]], from: '1958-07-14', until: 1960 },
  { shape: [['Kingdom of Jordan', 1960]], from: '1958-08-02', until: 1960 },
  { shape: [['Republic of Egypt', 1955]], from: 1956, until: '1956-10-29' },
  { shape: [['Republic of Egypt', 1955]], from: '1957-03-16', until: '1958-02-22' },
  {
    shape: [['Republic of Egypt', 1955]],
    as: 'United Arab Republic',
    from: '1958-02-22',
    until: '1967-06-11',
  },
  {
    shape: [['Second Syrian Republic', 1957]],
    as: 'United Arab Republic',
    from: 1961,
    until: '1961-09-28',
  },
  { shape: [['Kingdom of Jordan', 1966]], from: 1967, until: '1967-06-07' },
  { shape: [['Syrian Arab Republic', 1966]], from: 1967, until: '1967-06-10' },
  { shape: [['State of Israel', 1968]], from: 1973, until: 1976 },
  { shape: [['Arab Republic of Egypt', 1983]], from: '1982-04-25', until: 1983 },
  { shape: [['State of Kuwait', 1989]], from: 1990, until: '1990-08-02' },
  {
    shape: [['Iraqi Republic', 1990]],
    from: 1991,
    until: '1991-02-28',
    only: [['State of Kuwait', 1989]],
  },
  { shape: [['Iraqi Republic', 2000]], as: 'Republic of Iraq', from: 2006, until: 2014 },
  ...held(
    ['Yemen Arab Republic', "People's Democratic Republic of Yemen"],
    1989,
    1990,
    '1990-05-22',
  ),
  still(['Ottoman Empire', 1911], ['Albania', 1912], '1912-11-28'),

  // Afghanistan and the Caucasus
  {
    shape: [['Republic of Afghanistan', 1977]],
    as: 'Democratic Republic of Afghanistan',
    from: '1978-04-30',
    until: '1992-04-28',
  },
  {
    shape: [['Afghanistan Mujahideen', 1992]],
    as: 'Islamic State of Afghanistan',
    from: 1996,
    until: '1996-09-27',
  },
  { shape: [['Afghanistan', 2006]], from: '2001-12-22', until: 2006 },
  {
    shape: [['Russian Empire', 1803]],
    from: '1801-09-24',
    until: 1803,
    only: [['Kingdom of Kartli-Kakheti', 1802]],
  },

  // China: the Qing in the Yangtze valley and Sichuan, where Cliopatria is years out
  {
    shape: [['Qing Dynasty', 1653]],
    from: '1645-07-01',
    until: 1653,
    only: {
      outline: [
        [113, 29.5],
        [114.5, 27.5],
        [118, 27],
        [121.5, 27],
        [125, 28],
        [125, 36],
        [110, 36],
        [110, 31],
        [113, 29.5],
      ],
    },
  },
  { shape: [['Qing Dynasty', 1858]], from: 1859, until: 1868, only: box(100, 28.5, 108, 34) },
  // …one republic, whoever ruled Beijing, with Mongolia and Tuva going their own way
  { shape: [['Republic of China', 1913]], from: 1917, until: 1930 },
  // Xinjiang stayed the republic's, whoever its governor sided with
  { shape: [['Republic of China', 1943]], from: 1938, until: 1943, only: box(73, 34, 96.5, 49.5) },
  { shape: [['Empire of Japan', 1938]], from: '1937-12-13', until: 1938 },
  { shape: [['Empire of Japan', 1939]], from: '1938-10-27', until: 1939 },
  {
    shape: [['Republic of China', 1948]],
    from: 1949,
    until: '1949-04-23',
    only: {
      outline: [
        [97, 20],
        [125, 20],
        [125, 32.2],
        [118.5, 32.2],
        [116, 30],
        [110, 30],
        [97, 32],
        [97, 20],
      ],
    },
  },
  {
    shape: [['Great Mongol State', 1919]],
    as: 'Republic of China',
    from: '1919-11-22',
    until: '1921-07-11',
  },
  { shape: [['Great Mongol State', 1919]], from: '1921-07-11', until: 1922 },
  {
    shape: [['Republic of Uryankhay', 1912]],
    as: "Tuvan People's Republic",
    from: '1921-08-14',
    until: '1944-10-11',
  },
  {
    shape: [['Empire of Japan', 1936]],
    as: 'Manchukuo',
    from: '1932-03-01',
    until: '1945-08-18',
    only: [['Republic of China', 1930]],
  },
  {
    shape: [['Union of Soviet Socialist Republics', 1946]],
    from: '1945-08-18',
    until: 1946,
    only: [['Republic of China', 1930]],
  },
  {
    shape: [['Union of Soviet Socialist Republics', 1946]],
    from: '1945-08-25',
    until: 1946,
    only: box(141.5, 43.5, 157, 55),
  },
  { shape: [['Republic of China', 1946]], from: '1945-09-09', until: 1946 },
  {
    shape: [['Empire of Japan', 1936]],
    as: 'Republic of China',
    from: '1946-05-03',
    until: 1948,
    only: [['Republic of China', 1930]],
  },
  {
    shape: [['Communist Party of China', 1948]],
    from: '1946-05-03',
    until: 1948,
    only: [['Empire of Japan', 1936]],
  },
  { shape: [["People's Republic of China", 1950]], from: '1949-12-10', until: 1950 },
  { shape: [["People's Republic of China", 1953]], from: '1951-10-24', until: 1953 },
  {
    shape: [["People's Republic of China", 2000]],
    from: '1999-12-20',
    until: 2000,
    only: box(113.4, 22, 113.7, 22.4),
  },
  { shape: [['Estado Novo', 1943]], from: 1944, until: 1946, within: [113.4, 22, 113.7, 22.4] },
  // Korea, the Qing's vassal from 1637 but not theirs
  { shape: [['Joseon', 1640]], from: 1636, until: 1640 },
  // Japan and Korea, and the Ryukyus' own kings until 1879
  {
    shape: [['Maynila', 1550]],
    as: 'Ryukyu Kingdom',
    from: 1521,
    until: '1879-03-27',
    within: [123, 24, 130, 28],
  },
  { shape: [['Japan', 1973]], from: '1972-05-15', until: 1973, within: [122, 23, 131, 29] },
  { shape: [['Empire of Japan', 1870]], from: '1868-05-03', until: 1870 },
  {
    shape: [['Empire of Japan', 1911]],
    from: '1910-08-29',
    until: 1911,
    only: [['Korean Empire', 1910]],
  },
  { shape: [['Japan', 1953]], as: 'Occupied Japan', from: '1945-09-02', until: '1952-04-28' },
  { shape: [['Japan', 1953]], from: '1952-04-28', until: 1953 },
  {
    shape: [['Union of Soviet Socialist Republics', 1946]],
    from: '1945-09-08',
    until: 1946,
    only: KOREA,
  },
  { shape: [['United States of America', 1946]], from: '1945-09-08', until: 1946, only: KOREA },
  still(['United States of America', 1947], ['Republic of Korea', 1948], '1948-08-15'),
  still(
    ['Union of Soviet Socialist Republics', 1947],
    ["Democratic People's Republic of Korea", 1948],
    '1948-09-09',
  ),
  // South-east Asia: the Japanese conquest and the colonial powers' return
  {
    shape: [['French Indochina', 1895]],
    from: '1893-10-03',
    until: 1895,
    within: [99, 8, 110, 24],
  },
  {
    shape: [['British Colonial Empire', 1812]],
    from: '1811-09-18',
    until: 1812,
    only: [['Dutch East Indies', 1811]],
  },
  {
    shape: [['British Colonial Empire', 1812]],
    from: 1814,
    until: '1816-08-19',
    only: [['Dutch East Indies', 1814]],
  },
  { shape: [['Empire of Japan', 1943]], from: '1942-03-09', until: 1943 },
  {
    shape: [['French Indochina', 1940]],
    from: 1941,
    until: '1945-03-09',
    within: [99, 8, 110, 24],
  },
  {
    shape: [['French Indochina', 1946]],
    from: '1945-09-23',
    until: 1946,
    within: [99, 8, 110, 24],
  },
  { shape: [['Republic of Indonesia', 1946]], from: '1945-08-17', until: 1946 },
  { shape: [['British Colonial Empire', 1946]], from: '1945-09-12', until: 1946 },
  {
    shape: [['Dutch East Indies', 1949]],
    as: 'Netherlands New Guinea',
    from: '1949-12-27',
    until: '1963-05-01',
    only: box(131, -9.6, 141.1, 0.4),
  },
  {
    shape: [['Republic of Indonesia', 1976]],
    from: '1975-12-07',
    until: 1976,
    only: [['East Timor', 2006]],
  },
  {
    shape: [['East Timor', 2006]],
    as: 'United Nations Transitional Administration in East Timor',
    from: '1999-10-25',
    until: '2002-05-20',
  },
  {
    shape: [['Republic of Vietnam', 1957]],
    as: 'State of Vietnam',
    from: '1954-07-21',
    until: '1955-10-26',
  },
  { shape: [['Republic of Vietnam', 1957]], from: '1955-10-26', until: 1956 },
  { shape: [['Republic of Vietnam', 1960]], from: 1967, until: 1973 },
  {
    shape: [['Republic of Vietnam', 1960]],
    as: 'Republic of South Vietnam',
    from: '1975-04-30',
    until: '1976-07-02',
  },
  { shape: [['Democratic Republic of Vietnam', 1968]], from: 1976, until: '1976-07-02' },
  {
    shape: [['British Colonial Empire', 1962]],
    from: 1963,
    until: '1963-09-16',
    only: [['Malaysia', 1963]],
  },
  { shape: [['Federation of Malaya', 1962]], from: 1963, until: '1963-09-16' },
  // South Asia
  { shape: [['British Raj', 1946]], from: 1947, until: '1947-08-15' },
  { shape: [['Sri Lanka', 1948]], as: 'British Ceylon', from: 1947, until: '1948-02-04' },
  { shape: [['Kathmandu', 1761]], from: 1762, until: '1768-09-25' },
  { shape: [['Hyderabad State', 1947]], from: 1948, until: '1948-09-18' },
  { shape: [['Estado Novo', 1950]], from: 1961, until: '1961-12-19', within: [72, 14, 75, 21] },
  // Oceania
  {
    shape: [['Kingdom of Spain', 1897]],
    from: 1898,
    until: '1898-08-13',
    within: [116, 4, 127, 21],
  },
  { shape: [['New Zealand', 1948]], from: '1907-09-26', until: 1948 },
  { shape: [["Republic of Hawai'i", 1897]], from: 1898, until: '1898-08-12' },

  // Africa
  still(['Regency of Algiers', 1829], ['French Algeria', 1830], '1830-07-05'),
  {
    shape: [['French Africa', 1885]],
    from: '1881-05-12',
    until: 1885,
    only: [['Beylik of Tunis', 1880]],
  },
  {
    shape: [['French Africa', 1944]],
    from: '1943-05-13',
    until: 1944,
    only: [['Nazi Germany', 1943]],
  },
  {
    shape: [['Kingdom of Egypt', 1922]],
    as: 'Khedivate of Egypt',
    from: 1885,
    until: '1914-12-19',
  },
  {
    shape: [['Kingdom of Egypt', 1922]],
    as: 'Sultanate of Egypt',
    from: '1914-12-19',
    until: '1922-02-28',
  },
  { shape: [['Mahdist State', 1890]], from: '1885-01-26', until: 1890 },
  { shape: [['Mahdist State', 1897]], from: 1898, until: '1898-09-02' },
  { shape: [['British Empire', 1944]], from: '1943-01-23', until: 1944, only: box(9, 19, 26, 34) },
  {
    shape: [['Republic of Benin', 1961]],
    as: 'Republic of Dahomey',
    from: '1960-08-01',
    until: 1961,
  },
  { shape: [['Burkina Faso', 1961]], as: 'Upper Volta', from: '1960-08-05', until: 1961 },
  { shape: [['Eswatini', 1969]], as: 'Swaziland', from: '1968-09-06', until: 1969 },
  {
    shape: [['British Gold Coast', 1960]],
    as: 'British Cameroons',
    from: '1960-10-01',
    until: '1961-10-01',
    only: [['Republic of Cameroon', 1961]],
  },
  still(['Estado Novo', 1972], ['Republic of Guinea-Bissau', 1973], '1973-09-24'),
  { shape: [['Belgian Congo', 1890]], as: 'Congo Free State', from: '1885-07-01', until: 1890 },
  {
    shape: [['British Cape Colony', 1796]],
    from: '1795-09-16',
    until: 1796,
    within: [15, -36, 33, -26],
  },
  { shape: [['South African Republic', 1885]], from: '1881-08-03', until: 1885 },
  { shape: [['South African Republic', 1899]], from: 1900, until: '1900-06-05' },
  {
    shape: [["People's Republic of Zanzibar", 1963]],
    as: 'British Africa',
    from: 1963,
    until: '1963-12-10',
  },
  {
    shape: [["People's Republic of Zanzibar", 1963]],
    as: 'Sultanate of Zanzibar',
    from: '1963-12-10',
    until: '1964-01-12',
  },
  { shape: [['Ethiopian Empire', 1935]], from: 1936, until: '1936-05-05' },
  { shape: [['Ethiopia', 1942]], as: 'Ethiopian Empire', from: '1941-05-05', until: 1942 },
  { shape: [['Ethiopia', 1953]], as: 'Ethiopian Empire', from: '1952-09-15', until: 1953 },
  {
    shape: [['Federal Republic of Somalia', 1960]],
    as: 'Trust Territory of Somaliland',
    from: '1950-04-01',
    until: '1960-07-01',
    only: {
      outline: [
        [40, -3],
        [52, -3],
        [52, 12.5],
        [49, 12.5],
        [49, 8],
        [40, 8],
        [40, -3],
      ],
    },
  },
  {
    shape: [['South Africa', 1990]],
    as: 'Union of South Africa',
    from: '1910-05-31',
    until: '1915-07-09',
  },
  { shape: [['South Africa', 1932]], as: 'Union of South Africa', from: '1915-07-09', until: 1932 },
  still(['French Africa', 1955], ['Morocco', 1956], '1956-03-02'),
  still(['French Africa', 1955], ['Republic of Tunisia', 1956], '1956-03-20'),
  still(['British Africa', 1959], ['Federal Republic of Somalia', 1960], '1960-07-01'),
  still(['French Fifth Republic', 1959], ['Togo', 1960], '1960-04-27'),
  still(['French Fifth Republic', 1959], ['Madagascar', 1960], '1960-06-26'),
  still(['French Fifth Republic', 1959], ['Mali Federation', 1960], '1960-06-20'),
  still(['Belgian Congo', 1959], ['Democratic Republic of the Congo', 1960], '1960-06-30'),
  still(['British Africa', 1960], ['Sierra Leone', 1961], '1961-04-27'),
  still(['British Africa', 1960], ['Tanzania', 1961], '1961-12-09'),
  still(
    ['East Africa Protectorate', 1962],
    ['Republic of Kenya', 1963],
    '1963-12-12',
    'British Africa',
  ),
  still(['South Africa', 1989], ['Namibia', 1990], '1990-03-21'),
  still(['Ethiopia', 1991], ['State of Eritrea', 1992], '1993-05-24'),

  // The Americas
  {
    shape: [['British Colonial Empire', 1774]],
    from: 1775,
    until: '1776-07-04',
    within: [-90, 30, -60, 52],
  },
  {
    shape: [['British Colonial Empire', 1778]],
    from: '1776-09-15',
    until: 1778,
    only: box(-74.3, 40.4, -72, 41.2),
  },
  {
    shape: [['British Colonial Empire', 1778]],
    from: '1777-09-26',
    until: 1778,
    only: box(-76, 39.5, -74.7, 40.4),
  },
  {
    shape: [['United States of America', 1780]],
    from: '1778-06-18',
    until: 1780,
    only: box(-76, 39.5, -74.7, 40.4),
  },
  {
    // The Americans left Montreal in June 1776.
    shape: [['British Colonial Empire', 1779]],
    from: '1776-07-04',
    until: 1779,
    within: [-85, 43, -60, 53],
  },
  { shape: [['United States of America', 1860]], from: 1861, until: '1861-02-08' },
  {
    shape: [['United States of America', 1860]],
    from: '1861-02-08',
    until: 1862,
    only: BORDER_STATES,
  },
  {
    shape: [['French Louisiana', 1802]],
    from: 1803,
    until: '1803-12-20',
    within: [-107, 27, -88, 50],
  },
  {
    // New Mexico's towns along the Rio Grande
    shape: [['United States of America', 1890]],
    from: '1846-08-18',
    until: 1890,
    only: {
      outline: [
        [-107.6, 31.8],
        [-106, 31.8],
        [-105, 35.2],
        [-105, 37],
        [-106.5, 37],
        [-107.6, 34],
        [-107.6, 31.8],
      ],
    },
  },
  {
    shape: [['British Colonial Empire', 1762]],
    from: '1760-09-08',
    until: 1762,
    only: [['New France', 1761]],
  },
  {
    shape: [['British Colonial Empire', 1815]],
    from: 1814,
    until: 1815,
    only: [['United States of America', 1814]],
  },
  {
    shape: [['British Colonial Empire', 1948]],
    from: 1949,
    until: '1949-03-31',
    within: [-60, 46, -52, 61],
  },
  // St. Louis, west of the Mississippi and so Spanish
  {
    shape: box(-90.6, 38.4, -90.18, 38.8),
    as: 'Spanish Empire',
    from: '1770-05-20',
    until: '1803-12-20',
  },
  {
    shape: box(-90.6, 38.4, -90.18, 38.8),
    as: 'United States of America',
    from: '1803-12-20',
    until: 1820,
  },
  // Lima's coast, which Cliopatria leaves to Peru while Chile held the city
  {
    shape: box(-77.2, -12.3, -76.9, -11.8),
    as: 'Republic of Chile',
    from: '1881-01-17',
    until: '1883-10-23',
  },
  { shape: [['Greenland', 1940]], from: 1941, until: 1946 },
  { shape: [['United States of America', 1866]], from: '1865-05-09', until: 1866 },
  {
    shape: [['United States of America', 1868]],
    from: '1867-10-18',
    until: 1868,
    within: [-180, 50, -129, 72],
  },
  still(['Federated Republic of Mexico', 1835], ['Republic of Texas', 1836], '1836-03-02'),
  { shape: [['Second Federal Republic of Mexico', 1863]], from: 1864, until: '1864-04-10' },
  { shape: [['Second Mexican Empire', 1865]], from: '1864-04-10', until: 1865 },
  { shape: [['Mexico', 1912]], from: 1913, until: 1920 },
  // El Salvador's government held the capital through the civil war
  { shape: [['Republic of El Salvador', 1992]], from: 1979, until: 1992 },
  {
    shape: [['English Colonial Empire', 1659]],
    from: '1655-05-27',
    until: 1659,
    within: [-79, 17, -76, 19],
  },
  {
    shape: [['United States of America', 1900]],
    from: '1899-01-01',
    until: 1900,
    within: [-85, 17, -65, 24],
  },
  {
    shape: [['United States of America', 1908]],
    from: '1906-09-29',
    until: 1908,
    within: [-85, 19, -74, 24],
  },
  {
    shape: [['United States of America', 1916]],
    from: '1915-07-28',
    until: 1916,
    only: [['Republic of Haiti', 1915]],
  },
  { shape: [['Dominican Republic', 1915]], from: 1916, until: '1916-05-16' },
  {
    shape: [['United States of America', 1923]],
    from: 1924,
    until: '1924-07-12',
    only: [['Dominican Republic', 1924]],
  },
  {
    shape: [['French Louisiana', 1803]],
    as: 'First French Empire',
    from: 1805,
    until: '1809-01-14',
    within: [-55, 3, -51, 6],
  },
  {
    shape: [['French Louisiana', 1803]],
    as: 'Portuguese Empire',
    from: '1814-04-06',
    until: '1817-11-08',
    within: [-55, 3, -51, 6],
  },
  { shape: [['Gran Colombia', 1822]], from: '1821-06-24', until: 1822 },
  {
    shape: [['Republic of Peru', 1828]],
    from: '1821-07-28',
    until: 1828,
    only: box(-77.6, -12.6, -76, -11),
  },
  { shape: [['Republic of Peru', 1879]], from: 1880, until: '1881-01-17' },
  { shape: [['Republic of Peru', 1885]], from: '1883-10-23', until: 1885 },
  { shape: [['Republic of Chile', 1905]], from: 1880, until: 1905, only: [['Bolivia', 1890]] },
  {
    shape: [['Spanish Empire', 1809]],
    from: '1807-09-09',
    until: 1809,
    only: [['British Colonial Empire', 1807]],
  },
  still(['Empire of Brazil', 1827], ['Oriental Republic of Uruguay', 1828], '1828-08-27'),
  {
    shape: [['Portuguese Empire', 1821]],
    from: 1822,
    until: '1822-09-07',
    within: [-75, -36, -34, 6],
  },
  { shape: [['Republic of Cuba', 1907]], from: '1909-01-28', until: 1911 },
  { shape: [['Republic of Haiti', 1936]], from: '1934-08-15', until: 1936 },
  // Spain's North African towns, which Cliopatria hands to Tangier and Morocco from 1912
  ...spanish(CEUTA, 1912, 2012),
  ...spanish(MELILLA, 1956, 2012),
  // Gibraltar, taken in August 1704 (Cliopatria: 1706) and British since
  ...inTurn(BRITISH_REGIMES)(GIBRALTAR, '1704-08-04', 2012),
  // Tangier: Moroccan once the English left, an international zone (occupied by Spain from June
  // 1940 to October 1945), and Moroccan again from October 1956
  { shape: TANGIER, as: 'Sharifian Empire', from: '1684-02-06', until: 1912 },
  { shape: TANGIER, as: 'Tangier International Zone', from: 1912, until: '1940-06-14' },
  { shape: TANGIER, as: 'Francoist Spain', from: '1940-06-14', until: '1945-10-11' },
  { shape: TANGIER, as: 'Tangier International Zone', from: '1945-10-11', until: '1956-10-29' },
  { shape: TANGIER, as: 'Morocco', from: '1956-10-29', until: 2012 },
  // Monaco: French from 1793 to 1814, then under Sardinia's protection; Menton and Roquebrune
  // broke away in March 1848 and were sold to France in 1861
  { shape: MONACO_ALL, as: 'Principality of Monaco', from: 1642, until: '1793-02-15' },
  ...french(MONACO_ALL, '1793-02-15', '1814-05-30'),
  { shape: MONACO_ALL, as: 'Principality of Monaco', from: '1814-05-30', until: '1848-03-21' },
  { shape: MONACO, as: 'Principality of Monaco', from: '1848-03-21', until: 2012 },
  { shape: MENTON, as: 'Kingdom of Sardinia', from: '1848-03-21', until: '1861-02-02' },
  { shape: MENTON, as: 'Second French Empire', from: '1861-02-02', until: '1870-09-04' },
  // San Marino, Liechtenstein (whose own shape Cliopatria stops in 1814) and Andorra (French
  // with Catalonia from 1812 to 1814)
  { shape: SAN_MARINO, as: 'Republic of San Marino', from: 1463, until: 2012 },
  { shape: [['Principality of Liechtenstein', 1721]], from: '1719-01-23', until: 1721 },
  { shape: [['Principality of Liechtenstein', 1814]], from: 1815, until: 2012 },
  { shape: ANDORRA, as: 'Principality of Andorra', from: 1278, until: '1812-01-26' },
  { shape: ANDORRA, as: 'First French Empire', from: '1812-01-26', until: 1814 },
  { shape: ANDORRA, as: 'Principality of Andorra', from: 1814, until: 2012 },
  // Geneva, a republic from 1536, French from 1798 to 1813, a Swiss canton from 1815; and
  // Basel, Swiss from 1501
  { shape: GENEVA, as: 'Republic of Geneva', from: '1536-05-21', until: '1798-04-15' },
  ...french(GENEVA, '1798-04-15', '1813-12-31'),
  { shape: GENEVA, as: 'Republic of Geneva', from: '1813-12-31', until: '1815-05-19' },
  ...swiss(GENEVA, '1815-05-19', 2012),
  ...swiss(BASEL, '1501-07-13', 2012),
  // Singapore, founded in February 1819, and never part of the Federation of Malaya
  { shape: SINGAPORE, as: 'British Colonial Empire', from: '1819-02-06', until: 1820 },
  { shape: SINGAPORE, as: 'British Colonial Empire', from: '1957-08-31', until: 1958 },
  // Portuguese India until India took it in December 1961 (Dadra and Nagar Haveli in 1954)
  ...portuguese(TISWADI, '1510-11-25', 1543),
  ...portuguese(OLD_CONQUESTS, 1543, 1788),
  ...portuguese(GOA, 1788, '1961-12-19'),
  ...portuguese(DAMAN, '1559-02-02', '1961-12-19'),
  ...portuguese(DIU, '1535-10-25', '1961-12-19'),
  ...portuguese(DADRA_NAGAR_HAVELI, 1785, '1954-08-02'),
  // French India, handed back after Napoleon and handed over to India in 1954 (Chandernagore
  // in 1950)
  { shape: PONDICHERRY, as: 'French India', from: '1816-12-04', until: '1954-11-01' },
  { shape: KARAIKAL, as: 'French India', from: '1817-01-14', until: '1954-11-01' },
  { shape: MAHE, as: 'French India', from: 1817, until: '1954-11-01' },
  { shape: YANAM, as: 'French India', from: 1817, until: '1954-11-01' },
  { shape: CHANDERNAGORE, as: 'French India', from: '1816-12-04', until: '1950-05-02' },
  // Qingdao, Japanese from November 1914 and Chinese again from December 1922 until Japan took
  // it in January 1938; Weihaiwei, British until October 1930
  { shape: KIAUTSCHOU, as: 'Empire of Japan', from: '1914-11-07', until: 1915 },
  { shape: KIAUTSCHOU, as: 'Republic of China', from: '1922-12-10', until: '1938-01-10' },
  { shape: WEIHAIWEI, as: 'British Colonial Empire', from: 1929, until: '1930-10-01' },
  // Walvis Bay, British from 1878 and South African until 1994, never German
  ...inTurn(SOUTH_AFRICAN_REGIMES)(WALVIS_BAY, '1878-03-12', '1994-03-01'),
  // Trieste and Gorizia: German until May 1945, Yugoslav for forty days, then run by the Allies;
  // Gorizia Italian from 1947, Trieste a free territory until it went to Italy in 1954
  ...[GORIZIA_KARST, TRIESTE].flatMap((shape): Hold[] => [
    { shape, as: 'Nazi Germany', from: 1945, until: '1945-05-01' },
    { shape, as: 'Kingdom of Yugoslavia', from: '1945-05-01', until: '1945-06-12' },
    { shape, as: 'Allied Military Government', from: '1945-06-12', until: '1947-09-15' },
  ]),
  { shape: GORIZIA_KARST, as: 'Republic of Italy', from: '1947-09-15', until: 2012 },
  { shape: TRIESTE, as: 'Free Territory of Trieste', from: '1947-09-15', until: '1954-10-26' },
  { shape: TRIESTE, as: 'Republic of Italy', from: '1954-10-26', until: 2012 },
  { shape: ZARA, as: 'Kingdom of Italy', from: '1918-11-04', until: 1941 },
  // Vilnius, Lithuania's from October 1939 until the Soviet occupation
  { shape: VILNIUS_1939, as: 'Republic of Lithuania', from: '1939-10-28', until: '1940-06-17' },
  // Narva on the Estonian bank, and Pechory, Russian since 1945
  { shape: NARVA, as: 'Estonia', from: '1919-01-19', until: '1940-06-17' },
  { shape: NARVA, as: 'Republic of Estonia', from: '1991-08-20', until: 2012 },
  {
    shape: PECHORY,
    as: 'Union of Soviet Socialist Republics',
    from: '1991-08-20',
    until: '1991-12-26',
  },
  { shape: PECHORY, as: 'Russian Federation', from: '1991-12-26', until: 2012 },
  // Czechoslovakia until Munich (Cliopatria redraws it from January 1938); southern Slovakia
  // Hungarian from the First Vienna Award, but not Bratislava or Nitra, which stayed Slovak
  { shape: [['Czechoslovakia', 1937]], from: 1938, until: '1938-10-01' },
  {
    shape: [['Czechoslovakia', 1937]],
    from: '1938-10-01',
    until: '1938-11-02',
    only: [['Kingdom of Hungary', 1938]],
  },
  {
    shape: [['Slovakia', 1992]],
    as: 'Czechoslovakia',
    from: '1938-11-02',
    until: '1939-03-14',
    only: AWARD_NORTH_WEST,
  },
  {
    shape: [['Slovakia', 1992]],
    as: 'Slovak Republic',
    from: '1939-03-14',
    until: '1945-04-04',
    only: AWARD_NORTH_WEST,
  },
  {
    shape: [['Kingdom of Hungary', 1940]],
    from: '1938-11-02',
    until: '1939-03-15',
    only: AWARD_EAST,
  },
  // Bessarabia: the Moldavian Democratic Republic, then Romanian (Bender too) until the Soviet
  // occupation of June 1940
  {
    shape: BESSARABIA,
    as: 'Moldavian Democratic Republic',
    from: '1917-12-15',
    until: '1918-04-09',
  },
  { shape: BESSARABIA, as: 'Kingdom of Romania', from: '1918-04-09', until: '1940-06-28' },
  // (Romanian again in the war: see easternFront.ts)
  // Los Angeles, Spanish and then Mexican
  ...inTurn(CALIFORNIAN_REGIMES)(LA_BASIN, '1771-09-08', 1853),
  // The County of Nice: Savoy's from 1388 (Cliopatria gives it to Genoa, France and Milan), French
  // in two wars and from 1792 to 1814, France's from 1860; in the war Vichy's, then Italian-held
  // and German-held
  { shape: NICE, as: 'County of Savoy', from: '1388-09-28', until: '1416-02-19' },
  { shape: NICE, as: 'Duchy of Savoy', from: '1416-02-19', until: 1564 },
  { shape: NICE, as: 'House of Savoy', from: 1564, until: 1691 },
  { shape: NICE, as: 'Kingdom of France', from: 1691, until: 1697 },
  { shape: NICE, as: 'House of Savoy', from: 1697, until: 1707 },
  { shape: NICE, as: 'Kingdom of France', from: 1707, until: 1713 },
  { shape: NICE, as: 'House of Savoy', from: 1713, until: 1721 },
  { shape: NICE, as: 'Kingdom of Sardinia', from: 1721, until: '1792-09-29' },
  ...french(NICE, '1792-09-29', '1814-04-23'),
  { shape: NICE, as: 'Kingdom of Sardinia', from: '1814-04-23', until: '1860-06-14' },
  ...inTurn(NICE_REGIMES)(NICE, '1860-06-14', 2012),
  ...inTurn(MENTON_REGIMES)(MENTON, '1870-09-04', 2012),
  // Piedmont: Savoy's from 1418 (Cliopatria's Holy Roman Empire minor states), French-held from
  // 1536 (not the Aosta valley) to the peace of 1559, Turin until early 1563
  {
    shape: [['House of Savoy', 1564]],
    as: 'Duchy of Savoy',
    from: '1418-12-11',
    until: 1536,
    only: PIEDMONT_CORE,
  },
  {
    shape: [['Kingdom of France', 1540]],
    from: 1536,
    until: 1540,
    only: [['Duchy of Savoy', 1530]],
  },
  { shape: [['Duchy of Savoy', 1530]], from: 1536, until: '1559-04-03', only: AOSTA_VALLEY },
  { shape: [['House of Savoy', 1564]], from: '1559-04-03', until: 1564 },
  {
    shape: [['House of Savoy', 1564]],
    as: 'Kingdom of France',
    from: '1559-04-03',
    until: '1563-02-07',
    only: TURIN,
  },
  // Piedmont after the king left in 1798: French, Austrian-held from Suvorov's campaign to
  // Marengo, then French until 1814 (Cliopatria has the king back from 1800 to 1803)
  ...french([['Kingdom of Sardinia', 1790]], '1798-12-09', '1799-05-26').map((h) => ({
    ...h,
    only: PIEDMONT,
  })),
  {
    shape: [['Kingdom of Sardinia', 1790]],
    as: 'Habsburg Monarchy',
    from: '1799-05-26',
    until: '1800-06-14',
    only: PIEDMONT,
  },
  ...french([['Kingdom of Sardinia', 1790]], '1800-06-14', 1814).map((h) => ({
    ...h,
    only: PIEDMONT,
  })),
  // Fiume: Italian-held after the war, D'Annunzio's regency, a free state, then Italy's
  { shape: FIUME, as: 'Kingdom of Italy', from: '1918-11-17', until: '1919-09-12' },
  { shape: FIUME, as: 'Italian Regency of Carnaro', from: '1919-09-12', until: '1920-12-30' },
  { shape: FIUME, as: 'Free State of Fiume', from: '1920-12-30', until: '1924-03-16' },
  { shape: FIUME, as: 'Kingdom of Italy', from: '1924-03-16', until: '1943-09-10' },
  { shape: FIUME, as: 'Nazi Germany', from: '1943-09-10', until: '1945-05-03' },
  // Istria: Italian from the armistice of 1918, German-held from Italy's in 1943
  { shape: ISTRIA, as: 'Kingdom of Italy', from: '1918-11-04', until: '1943-09-10' },
  { shape: ISTRIA, as: 'Nazi Germany', from: '1943-09-10', until: '1945-05-01' },
  // The Panama Canal Zone, which Cliopatria leaves in Panama
  { shape: CANAL_ZONE, as: 'United States of America', from: '1904-05-04', until: '1979-10-01' },
  // The Falklands: British from 1833 (Cliopatria misses the west island, and 1942), and
  // Argentine for ten weeks in 1982
  { shape: FALKLANDS, as: 'British Colonial Empire', from: '1833-01-03', until: '1982-04-02' },
  { shape: FALKLANDS, as: 'Argentine Republic', from: '1982-04-02', until: '1982-06-14' },
  { shape: FALKLANDS, as: 'British Colonial Empire', from: '1982-06-14', until: 2000 },
  { shape: FALKLANDS, as: 'British Overseas Territories', from: 2000, until: 2012 },
  // The Dodecanese: German-held to the end of the war, then British until they went to Greece
  {
    shape: [['Kingdom of Greece', 1945]],
    as: 'Nazi Germany',
    from: '1944-10-12',
    until: '1945-05-08',
    only: DODECANESE,
  },
  {
    shape: [['Kingdom of Greece', 1945]],
    as: 'British Empire',
    from: '1945-05-08',
    until: '1947-03-31',
    only: DODECANESE,
  },
  // Corsica, freed by the Free French in October 1943
  {
    shape: [['French Fourth Republic', 1945]],
    as: 'Free French',
    from: '1943-10-04',
    until: '1944-06-03',
    only: CORSICA,
  },
  {
    shape: [['French Fourth Republic', 1945]],
    as: 'Provisional Government of the French Republic',
    from: '1944-06-03',
    until: '1944-08-25',
    only: CORSICA,
  },
  // Libya in the desert war: Cyrenaica changed hands with each offensive (Tobruk held out in
  // 1941, Cliopatria's hole), Tripoli fell in January 1943 and the Free French took the Fezzan
  { shape: [['Italian Africa', 1940]], from: 1941, until: '1941-01-22', only: EAST_OF_GAZALA },
  {
    shape: [['British Empire', 1944]],
    from: '1941-01-22',
    until: '1941-02-07',
    only: EAST_OF_GAZALA,
  },
  { shape: [['Italian Africa', 1940]], from: 1941, until: '1941-02-07', only: WEST_OF_GAZALA },
  { shape: [['British Empire', 1944]], from: '1941-02-07', until: '1941-04-04', only: CYRENAICA },
  { shape: [['British Empire', 1944]], from: '1941-04-04', until: '1941-12-24', only: TOBRUK },
  { shape: [['British Empire', 1944]], from: '1941-12-24', until: '1942-01-29', only: CYRENAICA },
  { shape: [['Italian Africa', 1940]], from: 1942, until: '1943-01-23', only: TRIPOLITANIA },
  {
    shape: [['Italian Africa', 1940]],
    from: '1942-01-29',
    until: '1942-06-21',
    only: WEST_OF_GAZALA,
  },
  {
    shape: [['British Empire', 1944]],
    from: '1942-01-29',
    until: '1942-06-21',
    only: EAST_OF_GAZALA,
  },
  { shape: [['Italian Africa', 1940]], from: '1942-06-21', until: '1942-11-13', only: CYRENAICA },
  {
    shape: [['Italian Africa', 1940]],
    from: '1942-11-13',
    until: '1942-11-20',
    only: WEST_OF_GAZALA,
  },
  {
    shape: [['British Empire', 1944]],
    from: '1942-11-13',
    until: '1942-11-20',
    only: EAST_OF_GAZALA,
  },
  { shape: [['British Empire', 1944]], from: '1942-11-20', until: '1943-01-23', only: CYRENAICA },
  { shape: [['French Africa', 1944]], from: '1943-01-13', until: 1944, only: FEZZAN },
  // Tunisia: the Axis bridgehead from the landings of November 1942 to the surrender in May
  { shape: [['Nazi Germany', 1943]], from: '1942-11-09', until: 1943, only: TUNISIA },
  { shape: [['French Africa', 1944]], from: '1943-05-13', until: 1944, only: TUNISIA },
  // Corsica, occupied by Italy from November 1942
  {
    shape: [['French Fourth Republic', 1945]],
    as: 'Kingdom of Italy',
    from: '1942-11-11',
    until: 1943,
    only: CORSICA,
  },
  // Cliopatria's Germany of 1944 keeps squares of land near Rome, Orbetello and Elba and in
  // Sicily (see STRAYS): Italian once the front had passed them
  ...(
    [
      [box(11.9, 41.8, 12.45, 42.15), '1944-06-05'],
      [box(10.95, 42.35, 11.25, 42.7), '1944-06-20'],
      [box(10.2, 42.65, 10.45, 42.8), '1944-06-20'],
      [box(14.4, 36.6, 14.7, 36.95), 1944],
    ] as const
  ).map(([only, from]) => ({
    shape: [['Nazi Germany', 1944]] as const,
    as: 'Kingdom of Italy',
    from,
    until: 1945,
    only,
  })),
  // Turin, French-held from 1536 (before Cliopatria's France of 1540)
  {
    shape: [['House of Savoy', 1564]],
    as: 'Kingdom of France',
    from: 1536,
    until: 1540,
    only: TURIN,
  },
]

/** The North German Confederation was one federal state; Cliopatria draws its members apart. */
const NORTH_GERMANS = [
  'Kingdom of Saxony',
  'Duchy of Mecklenburg',
  'Duchy of Oldenburg',
  'Duchy of Brunswick',
  'Duchy of Anhalt',
  'Grand Duchy of Saxe-Weimar-Eisenach',
  'Saxe-Altenburg',
  'Saxe-Coburg and Gotha',
  'Principality of Reuss-Gera',
  'Schwarzburg-Rudolstadt',
  'Principality of Waldeck and Pyrmont',
  'Principality of Lippe',
  'Free City of Lübeck',
  'Free City of Bremen',
  'Free City of Hamburg',
]

const SOUTH_GERMANS = [
  'Kingdom of Bavaria',
  'Kingdom of Württemberg',
  'Grand Duchy of Baden',
  'Grand Duchy of Hesse',
]

/**
 * Cliopatria's Nazi Germany holds about 150 squares of land, a few km across,
 * all over Europe and the Middle East (Stockholm, Istanbul, Rome, Basra, the
 * Golan), cut out of the countries round them. Each box here holds only such
 * squares, until the year Germany truly took the land (its own records cover
 * it from then); they go back to the polity round them.
 */
const NAZI_STRAYS: [Box, When, When][] = [
  [[-10, 36, 4.5, 42.6], 1936, 1945], // Portugal, the Balearics, the Cerdanya
  [[-8, 53, 2, 63], 1936, 1945], // Britain, the Faroes
  [[17.5, 59, 19.5, 60], 1936, 1945], // Stockholm
  [[22.5, 59.6, 23.3, 60.2], 1936, 1945], // Hanko
  [[24.5, 64.8, 25.2, 65.3], 1936, 1945], // Hailuoto
  [[29, 59.75, 36.3, 63.4], 1936, 1945], // Leningrad, Karelia, Lake Ladoga
  [[4, 57.9, 31.5, 71.5], 1936, 1940], // Norway, Estonia
  [[34, 29, 50, 42.2], 1936, 1945], // Gaza, the Golan, Syria, Iraq, Armenia, the Caspian
  [[28.5, 40.8, 29.5, 41.3], 1936, 1945], // Istanbul
  [[25.75, 40.05, 26.9, 40.65], 1936, 1945], // Gökçeada, the Dardanelles
  [[11.9, 41.8, 12.45, 42.15], 1936, 1944], // Rome (German-held in 1944, held below)
  [[10.95, 42.35, 11.25, 42.7], 1936, 1944], // Monte Argentario
  [[10.2, 42.65, 10.45, 42.8], 1936, 1944], // Elba
  [[12.4, 43.6, 12.8, 43.9], 1936, 1944], // Rimini
  [[14.4, 36.6, 14.7, 36.95], 1936, 1944], // Sicily
  [[7, 43.55, 7.3, 43.85], 1936, 1945], // Antibes
  [[13.8, 44.7, 14, 44.9], 1936, 1944], // Pula
  [[19.5, 34.5, 27, 41.5], 1936, 1941], // Greece
  [[20.2, 37.5, 21, 38.8], 1941, 1944], // the Ionian islands, Italian-held to 1943
  [[25.3, 36.95, 25.6, 37.25], 1941, 1944], // Naxos, Italian-held to 1943
  [[15, 42.3, 19.95, 46.7], 1936, 1944], // Yugoslavia, Albania, Hungary
  [[16.4, 47, 16.6, 47.85], 1936, 1938], // Burgenland
  [[20.9, 49.3, 21.5, 49.5], 1936, 1939], // Slovakia
  [[3.3, 51.2, 5.6, 53.5], 1936, 1940], // the Netherlands
  [[5.7, 49.4, 5.95, 50.25], 1936, 1940], // Luxembourg
  [[21.3, 56.2, 21.9, 56.45], 1936, 1942], // Latvia
  [[27.2, 57.8, 28.15, 59.25], 1936, 1942], // Lake Peipus
  [[33.5, 45.9, 34.5, 46.3], 1936, 1945], // the isthmus of Crimea
  [[27.7, 46.9, 28.05, 47.2], 1940, 1945], // Moldova
]
const STRAYS: Stray[] = NAZI_STRAYS.map(([within, from, until]) => ({
  name: 'Nazi Germany',
  from,
  until,
  within,
}))

export const CORRECTIONS: Corrections = {
  strays: STRAYS,
  renames: [
    ...RENAMES,
    ...CANADA,
    ...NORTH_GERMANS.map((name): Rename => ({
      name,
      to: 'North German Confederation',
      from: name === 'Kingdom of Saxony' ? 1868 : '1867-07-01',
      until: 1871,
    })),
  ],
  successions: [...EARLY_SUCCESSIONS, ...MODERN_SUCCESSIONS],
  trims: TRIMS,
  beginnings: BEGINNINGS,
  holds: HOLDS,
  leagues: [
    {
      tie: 'Member of the Confederation of the Rhine',
      from: '1806-07-12',
      until: '1813-11-04',
      members: [
        ...NORTH_GERMANS.filter((n) => !n.startsWith('Free City')),
        ...SOUTH_GERMANS,
        'Grand Duchy of Berg',
        'Kingdom of Westphalia',
        'Duchy of Nassau',
        'Grand Duchy of Würzburg',
        'Principality of Hohenzollern-Sigmaringen',
      ],
    },
    {
      tie: 'Member of the German Confederation',
      from: '1815-06-08',
      until: '1866-08-23',
      members: [
        ...NORTH_GERMANS,
        ...SOUTH_GERMANS,
        'Austrian Empire',
        'Kingdom of Prussia',
        'Kingdom of Hanover',
        'Electorate of Hesse',
        'Duchy of Nassau',
        'Free City of Frankfurt',
        'Principality of Liechtenstein',
        'Principality of Hohenzollern-Sigmaringen',
      ],
    },
  ],
  added: {
    'State of Zhao': { wiki: 'Zhao (state)' },
    'Kingdom of Haiti': { wiki: 'Kingdom of Haiti' },
    'Electorate of Bavaria': { wiki: 'Electorate of Bavaria' },
    'British Occupation Zone': { wiki: 'British occupation zone in Germany' },
    'American Occupation Zone': { wiki: 'American occupation zone in Germany' },
    'French Occupation Zone': { wiki: 'French occupation zone in Germany' },
    Bizone: { wiki: 'Bizone' },
    'Kingdom of Macedon': { wiki: 'Macedonia (ancient kingdom)' },
    'Delian League': { wiki: 'Delian League' },
    'League of Corinth': { wiki: 'League of Corinth' },
    Sogdia: { wiki: 'Sogdia' },
    Gandhara: { wiki: 'Gandhara' },
    Khwarazm: { wiki: 'Khwarazm' },
    'Twenty-eighth Dynasty of Egypt': { wiki: 'Twenty-eighth Dynasty of Egypt' },
    'Twenty-ninth Dynasty of Egypt': { wiki: 'Twenty-ninth Dynasty of Egypt' },
    'Duchy of Lucca': { wiki: 'Duchy of Lucca' },
    Réunion: { wiki: 'Réunion' },
    'Occupied Constantinople': { wiki: 'Occupation of Constantinople' },
    'Government of the Grand National Assembly': {
      wiki: 'Government of the Grand National Assembly',
    },
    'Arab Kingdom of Syria': { wiki: 'Arab Kingdom of Syria' },
    'Democratic Republic of Afghanistan': { wiki: 'Democratic Republic of Afghanistan' },
    'Islamic State of Afghanistan': { wiki: 'Islamic State of Afghanistan' },
    'Three Feudatories': { wiki: 'Revolt of the Three Feudatories' },
    'Congo Free State': { wiki: 'Congo Free State' },
    'Dutch Surinam': { wiki: 'Surinam (Dutch colony)' },
    'Hospitaller Malta': { wiki: 'Hospitaller Malta' },
    'Transcaucasian Commissariat': { wiki: 'Transcaucasian Commissariat' },
    'Slovak Republic': { wiki: 'Slovak Republic (1939–1945)' },
    'British Ceylon': { wiki: 'British Ceylon' },
    'Netherlands New Guinea': { wiki: 'Dutch New Guinea' },
    'United Nations Transitional Administration in East Timor': {
      wiki: 'United Nations Transitional Administration in East Timor',
    },
    'Sultanate of Egypt': { wiki: 'Sultanate of Egypt' },
    'British Cameroons': { wiki: 'British Cameroons' },
    'Trust Territory of Somaliland': { wiki: 'Trust Territory of Somaliland' },
    'Eastern Jin': { wiki: 'Jin dynasty (266–420)' },
    'Kingdom of Odoacer': { wiki: 'Odoacer' },
    Parliamentarians: { wiki: 'Roundhead' },
    'July Monarchy': { wiki: 'July Monarchy' },
    'French Cochinchina': { wiki: 'French Cochinchina' },
    'Provisional Government of the French Republic': {
      wiki: 'Provisional Government of the French Republic',
    },
    'Kingdom of Holland': { wiki: 'Kingdom of Holland' },
    'Soviet Russia': { wiki: 'Russian Soviet Federative Socialist Republic' },
    'Kingdom of Serbs, Croats and Slovenes': { wiki: 'Kingdom of Yugoslavia' },
    'First Hungarian Republic': { wiki: 'First Hungarian Republic' },
    "Polish People's Republic": { wiki: "Polish People's Republic" },
    'Hungarian Revolution': { wiki: 'Hungarian Revolution of 1956' },
    'Federal Republic of Yugoslavia': { wiki: 'Serbia and Montenegro' },
    'Soviet Occupation Zone': { wiki: 'Soviet occupation zone in Germany' },
    'West Berlin': { wiki: 'West Berlin' },
    'Turkish Federated State of Cyprus': { wiki: 'Turkish Federated State of Cyprus' },
    'Occupied Enemy Territory Administration': { wiki: 'Occupied Enemy Territory Administration' },
    'Mandatory Palestine': { wiki: 'Mandatory Palestine' },
    'Emirate of Transjordan': { wiki: 'Emirate of Transjordan' },
    'Mandatory Iraq': { wiki: 'Mandatory Iraq' },
    'State of Bahrain': { wiki: 'Bahrain' },
    'Coalition Provisional Authority': { wiki: 'Coalition Provisional Authority' },
    'Dominion of India': { wiki: 'Dominion of India' },
    'Dominion of Pakistan': { wiki: 'Dominion of Pakistan' },
    'Dominion of Ceylon': { wiki: 'Dominion of Ceylon' },
    "Tuvan People's Republic": { wiki: "Tuvan People's Republic" },
    Manchukuo: { wiki: 'Manchukuo' },
    'Occupied Japan': { wiki: 'Occupation of Japan' },
    'State of Vietnam': { wiki: 'State of Vietnam' },
    'Republic of South Vietnam': {
      wiki: 'Provisional Revolutionary Government of the Republic of South Vietnam',
    },
    'Khmer Republic': { wiki: 'Khmer Republic' },
    Siam: { wiki: 'History of Thailand (1932–1973)' },
    'Dutch West India Company': { wiki: 'Dutch West India Company' },
    'British West Africa': { wiki: 'British West Africa' },
    'Lagos Colony': { wiki: 'Lagos Colony' },
    'Colonial Nigeria': { wiki: 'Colonial Nigeria' },
    'Union of South Africa': { wiki: 'Union of South Africa' },
    Tanganyika: { wiki: 'Tanganyika (1961–1964)' },
    'Upper Volta': { wiki: 'Republic of Upper Volta' },
    'Republic of Dahomey': { wiki: 'Republic of Dahomey' },
    Swaziland: { wiki: 'Eswatini' },
    'Dutch Brazil': { wiki: 'Dutch Brazil' },
    'Provisional Government of Hawaii': { wiki: 'Provisional Government of Hawaii' },
    'West Indies Associated States': { wiki: 'West Indies Associated States' },
    'Principality of Aschaffenburg': { wiki: 'Principality of Aschaffenburg' },
    'Principality of Frankfurt': { wiki: 'Grand Duchy of Frankfurt' },
    'Grand Duchy of Frankfurt': { wiki: 'Grand Duchy of Frankfurt' },
    'Austro-Bavarian Joint Administration': { wiki: 'Circle of the Rhine' },
    'Republic of Geneva': { wiki: 'Republic of Geneva' },
    'Allied Military Government': { wiki: 'Morgan Line' },
    'Free Territory of Trieste': { wiki: 'Free Territory of Trieste' },
    'Klaipėda Region': { wiki: 'Klaipėda Region' },
    'Moldavian Democratic Republic': { wiki: 'Moldavian Democratic Republic' },
    'Italian Regency of Carnaro': { wiki: 'Italian Regency of Carnaro' },
    'Free State of Fiume': { wiki: 'Free State of Fiume' },
  },
  respelled: {
    'State of Zhao': { name: 'Zhao' },
    Taliban: { name: 'Islamic Emirate of Afghanistan' },
    'Federated Republic of Germany': { name: 'Germany' },
    'Republic of Brazil': { name: 'Federative Republic of Brazil' },
    'Federated Republic of Brazil': { name: 'Federative Republic of Brazil' },
    'Unitary State of Brazil': { name: 'Brazil (Vargas Era)', wiki: 'Vargas era' },
    'Federated Republic of Mexico': { name: 'First Mexican Republic' },
    "Kingdom of Hawaï'i": { name: 'Hawaiian Kingdom' },
    "Republic of Hawai'i": { name: 'Republic of Hawaii' },
    'Serbia-Montenegro': { name: 'Serbia and Montenegro' },
    'Former Yugoslav Republic of Macedonia': { name: 'Republic of Macedonia' },
    Éire: { name: 'Ireland' },
    'Republic of Syria': { name: 'Syrian Arab Republic' },
    'Communist Laos': { name: "Lao People's Democratic Republic" },
    'Khmer Rouge': { name: 'Democratic Kampuchea' },
    'Communist Cuba': { name: 'Republic of Cuba' },
  },
}
