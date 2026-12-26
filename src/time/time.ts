/**
 * PhiloTerra represents every moment as a single number: a decimal
 * *astronomical* year. Year 0 is 1 BCE, -1 is 2 BCE, and 2026.5 is roughly
 * the middle of 2026. One number covers deep geologic time, history, the
 * present and the future, and every layer reads the same value.
 *
 * Every date is in the Gregorian calendar, extended back before its 1582
 * introduction (as JS Date does). Dates that sources give in the Julian
 * calendar are converted with `fromJulianCalendar`.
 */
import { clamp, interpolate, mod, type Stops } from '../lib/math.ts'

/** Reference year for "before present" (BP), following the radiocarbon convention. */
export const BP_REFERENCE_YEAR = 1950

/** JS Date supports ±8.64e15 ms around 1970, which is about ±271,821 years. */
const MAX_DATE_YEAR = 271_820

/** One day, in years. */
export const DAY_IN_YEARS = 1 / 365.25

export type TimeMode = 'historical' | 'prehistoric' | 'geologic'

/** What each is called. */
export const TIME_MODE_NAMES: Record<TimeMode, string> = {
  historical: 'History',
  prehistoric: 'Pre-history',
  geologic: 'Deep time',
}

function startOfYearMs(year: number): number {
  const d = new Date(0)
  d.setUTCFullYear(year, 0, 1)
  d.setUTCHours(0, 0, 0, 0)
  return d.getTime()
}

/** Converts a Date to a decimal astronomical year. */
export function dateToYear(date: Date): number {
  const y = date.getUTCFullYear()
  const start = startOfYearMs(y)
  const end = startOfYearMs(y + 1)
  return y + (date.getTime() - start) / (end - start)
}

/** "1969-07-16": the UTC calendar date (for years 0–9999). */
export function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10)
}

/** Converts a decimal astronomical year to a Date, or null if it is outside JS Date range. */
export function yearToDate(year: number): Date | null {
  if (!Number.isFinite(year) || Math.abs(year) > MAX_DATE_YEAR) return null
  const y = Math.floor(year)
  const start = startOfYearMs(y)
  const end = startOfYearMs(y + 1)
  return new Date(start + (year - y) * (end - start))
}

/**
 * Decimal year for a Gregorian date and UTC time; `year` is astronomical
 * (-43 = 44 BCE). Uses setUTCFullYear, since Date.UTC turns years 0–99 into
 * 1900–1999. Out-of-range days roll over (31 April is 1 May).
 */
export function gregorianYear(
  year: number,
  month: number,
  day: number,
  hour = 12,
  minute = 0,
): number {
  return dateToYear(gregorianDate(year, month, day, hour, minute))
}

function gregorianDate(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
): Date {
  const d = new Date(0)
  d.setUTCFullYear(year, month - 1, day)
  d.setUTCHours(hour, minute, 0, 0)
  return d
}

/** Days from 1970-01-01 to the Julian Day Number epoch's day count. */
const UNIX_EPOCH_JDN = 2_440_588

/**
 * Decimal (Gregorian) year for a date given in the Julian calendar, as
 * historians give dates before 1582: Julian 29 May 1453 is 7 June, Gregorian.
 * `year` is astronomical (-43 = 44 BCE); hour and minute are UTC.
 */
export function fromJulianCalendar(
  year: number,
  month: number,
  day: number,
  hour = 12,
  minute = 0,
): number {
  // Julian calendar date → Julian Day Number (Fliegel & Van Flandern).
  const a = Math.floor((14 - month) / 12)
  const y = year + 4800 - a
  const m = month + 12 * a - 3
  const jdn = day + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - 32_083
  const ms = (jdn - UNIX_EPOCH_JDN) * 86_400_000 + (hour * 60 + minute) * 60_000
  return dateToYear(new Date(ms))
}

export type ClockFormat = '24h' | '12h'

/** A time of day from minutes after midnight: "18:05", or "6:05 PM" on a 12-hour clock. */
export function formatClock(minutes: number, clock: ClockFormat = '24h'): string {
  const total = mod(Math.round(minutes), 1440)
  const h = Math.floor(total / 60)
  const mm = String(total % 60).padStart(2, '0')
  if (clock === '12h') return `${h % 12 || 12}:${mm} ${h < 12 ? 'AM' : 'PM'}`
  return `${String(h).padStart(2, '0')}:${mm}`
}

let nowCache = { ms: -Infinity, year: 0 }

/**
 * The present as a decimal year. Cached for a second: it is called from hot
 * paths (filters over thousands of items while the slider moves), and a
 * second makes no visible difference.
 */
export function nowYear(): number {
  const ms = Date.now()
  if (ms - nowCache.ms > 1000) nowCache = { ms, year: dateToYear(new Date(ms)) }
  return nowCache.year
}

/** Whether a year is within `days` of the present, either side. */
export function withinDaysOfNow(year: number, days: number): boolean {
  return Math.abs(year - nowYear()) < days * DAY_IN_YEARS
}

/** Millions of years before present, to an astronomical year. */
export function maToYear(ma: number): number {
  return BP_REFERENCE_YEAR - ma * 1e6
}

export function yearToMa(year: number): number {
  return (BP_REFERENCE_YEAR - year) / 1e6
}

/**
 * Calendar label of the year alone, e.g. "44 BCE" or "1492". Years of five
 * digits take a separator, as they're written ("10,001 BCE"); shorter ones don't.
 */
export function formatCalendarYear(year: number): string {
  const y = Math.floor(year)
  const n = y <= 0 ? 1 - y : y
  const digits = n >= 10_000 ? n.toLocaleString('en') : String(n)
  return y <= 0 ? `${digits} BCE` : digits
}

/** How finely history is shown and stepped through at a given time (see `timeStep`). */
export type TimeStep = 'day' | 'month' | 'year' | 'decade'

/**
 * The resolution of history at a year: days from 1700, months from 1400,
 * years from 1 CE, and decades for 1 BCE and earlier. Finer would be false
 * precision for most records, and too fine to drag through on the slider.
 */
export function timeStep(year: number): TimeStep {
  if (year >= 1700) return 'day'
  if (year >= 1400) return 'month'
  if (year >= 1) return 'year'
  return 'decade'
}

/** A year before 1 CE as a round number of years BCE: 10, 20, 30… BCE. */
const bceDecade = (year: number) => Math.max(10, Math.round((1 - Math.floor(year)) / 10) * 10)

/** The start of the given month (1–12, rolling over), 00:00 UTC. */
const monthStart = (year: number, month: number) => gregorianYear(year, month, 1, 0)

/**
 * A year rounded to its era's resolution (`timeStep`): the start of its
 * month or year, or the nearest round decade BCE. Days are left as they are,
 * keeping the time of day (the sky and day/night layers show it).
 */
export function snapToStep(year: number): number {
  if (timeModeOf(year) === 'prehistoric') return snapPrehistory(year)
  switch (timeStep(year)) {
    case 'day':
      return year
    case 'month': {
      const d = yearToDate(year)!
      return monthStart(d.getUTCFullYear(), d.getUTCMonth() + 1)
    }
    case 'year':
      return Math.floor(year)
    case 'decade':
      return 1 - bceDecade(year)
  }
}

/** Pre-history's step: a century in the last 20,000 years, then coarser as its dates are. */
function prehistoryStep(bp: number): number {
  if (bp < 20_000) return 100
  if (bp < 100_000) return 1000
  if (bp < 1_000_000) return 10_000
  return 50_000
}

/** A year of pre-history rounded to its step: a round number as it is shown, BCE or years ago. */
function snapPrehistory(year: number): number {
  const bp = BP_REFERENCE_YEAR - year
  const step = prehistoryStep(bp)
  const snapped =
    bp < 20_000
      ? 1 - Math.round((1 - year) / step) * step
      : BP_REFERENCE_YEAR - Math.round(bp / step) * step
  return clamp(snapped, PREHISTORY_MIN_YEAR, HISTORICAL_MIN_YEAR - 1)
}

/** One step forwards (1) or back (-1) from a year, at its era's resolution. */
export function stepTime(year: number, direction: 1 | -1): number {
  if (timeModeOf(year) === 'prehistoric') {
    const bp = BP_REFERENCE_YEAR - year
    // Going forwards from where the step changes takes the finer one.
    return snapPrehistory(year + direction * prehistoryStep(direction > 0 ? bp - 1 : bp))
  }
  const from = snapToStep(year)
  let next: number
  switch (timeStep(from)) {
    case 'day':
      next = dateToYear(new Date(yearToDate(from)!.getTime() + direction * 86_400_000))
      break
    case 'month': {
      const d = yearToDate(from)!
      next = monthStart(d.getUTCFullYear(), d.getUTCMonth() + 1 + direction)
      break
    }
    case 'year':
      next = from + direction
      break
    case 'decade': {
      const bce = bceDecade(from) - 10 * direction
      next = bce < 10 ? 1 : 1 - bce
      break
    }
  }
  return snapToStep(next)
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] // prettier-ignore

/**
 * Human-readable label for any year. Deep time is shown in Ma (millions of
 * years ago), earlier pre-history in years ago; history at its era's resolution
 * (`timeStep`): "1969-07-16", "March 1492", "800", "44 BCE".
 */
export function formatYear(year: number): string {
  const bp = BP_REFERENCE_YEAR - year
  if (bp >= 1e6) {
    const ma = bp / 1e6
    return `${ma < 10 ? ma.toFixed(2) : ma.toFixed(0)} Ma`
  }
  if (bp >= 20_000) return `${(Math.round(bp / 1000) * 1000).toLocaleString('en')} years ago`
  const step = timeStep(year)
  const d = year < 10_000 ? yearToDate(year) : null
  if (d && step === 'day') return isoDate(d)
  if (d && step === 'month') return `${MONTH_NAMES[d.getUTCMonth()]} ${d.getUTCFullYear()}`
  return formatCalendarYear(year)
}

/** Noon on a Gregorian date, or null for one that doesn't exist, such as 30 February. */
function existingDate(year: number, month: number, day: number): number | null {
  const d = gregorianDate(year, month, day, 12, 0)
  return d.getUTCMonth() === month - 1 && d.getUTCDate() === day ? dateToYear(d) : null
}

/** A month by its name or its first three letters (or more), 1–12, or null. */
function monthNamed(name: string): number | null {
  if (name.length < 3) return null
  const i = MONTH_NAMES.findIndex((m) => m.toLowerCase().startsWith(name))
  return i < 0 ? null : i + 1
}

/**
 * Parses a date typed by a user, in the Gregorian calendar: a year ("1492",
 * "44 BCE", "AD 79", or astronomical "-43"), a month ("March 1492",
 * "1492-03"), a day ("2024-04-08", "8 April 2024", "April 8, 2024", "15 March
 * 44 BCE"), or an age ("66 Ma", "20 ka", "50,000 years ago"). Null for anything else, dates that
 * don't exist among them: there was no year 0 BCE or 0 CE.
 */
export function parseYearInput(input: string): number | null {
  // "1,000 B.C." is 1000 bc; "April 8, 2024" keeps its parts apart.
  const s = input
    .trim()
    .toLowerCase()
    .replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
    .replace(/\b([abc])\.\s?([cde])\.(?:\s?(e)\.)?/g, '$1$2$3')
    .replace(/[,\s]+/g, ' ')
  let m = s.match(/^(\d+(?:\.\d+)?) ?(ma|ka)$/)
  if (m) return m[2] === 'ma' ? maToYear(Number(m[1])) : BP_REFERENCE_YEAR - Number(m[1]) * 1000
  m = s.match(/^(\d+(?:\.\d+)?) ?(million |thousand )?years ago$/)
  if (m) {
    const unit = m[2] === 'million ' ? 1e6 : m[2] === 'thousand ' ? 1000 : 1
    return BP_REFERENCE_YEAR - Number(m[1]) * unit
  }
  m = s.match(/^-(\d+)$/)
  if (m) return Number(m[1]) ? -Number(m[1]) : null
  m = s.match(/^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/)
  if (m) {
    const [year, month] = [Number(m[1]), Number(m[2])]
    if (!year || month < 1 || month > 12) return null
    return m[3] ? existingDate(year, month, Number(m[3])) : monthStart(year, month)
  }

  // [day] [month name] year [era], the day after the month ("April 8 2024"), or the era first ("AD 79").
  m = s.match(
    /^(?:(\d{1,2})(?:st|nd|rd|th)? )?(?:([a-z]{3,})\.? )?(?:(\d{1,2})(?:st|nd|rd|th)? )?(?:(ad|ce) ?)?(\d+) ?(bce|bc|ce|ad)?$/,
  )
  if (!m) return null
  const [, before, name, after, eraFirst, digits, eraLast] = m
  const number = Number(digits)
  if (!number || (eraFirst && eraLast) || (before && after)) return null
  const year = eraLast?.startsWith('b') ? 1 - number : number
  const day = before ?? after
  if (!name) return day ? null : year
  const month = monthNamed(name)
  if (!month) return null
  return day ? existingDate(year, month, Number(day)) : monthStart(year, month)
}

/** A mapping between slider position in [0, 1] and a year. */
export interface TimeScale {
  toYear(position: number): number
  toPosition(year: number): number
}

/**
 * Piecewise-linear scale through (position, year) points, read when used so
 * an end at "now" keeps up with the clock: more slider space for recent centuries.
 */
function piecewiseScale(points: () => Stops): TimeScale {
  return {
    toYear: (position) => interpolate(points(), position),
    toPosition: (year) =>
      interpolate(
        points().map(([p, y]) => [y, p] as const),
        year,
      ),
  }
}

/**
 * The earliest moment of history (4000 BCE, about when written records begin)
 * and the left end of its slider; earlier dates are pre-history.
 */
export const HISTORICAL_MIN_YEAR = -3999

/** The earliest moment of pre-history, before the first stone tools; earlier dates are deep time. */
export const PREHISTORY_MIN_YEAR = maToYear(4)
/** Where pre-history opens: Homo sapiens, Neanderthals, Denisovans and island humans, all at once. */
export const PREHISTORY_DEFAULT_YEAR = BP_REFERENCE_YEAR - 55_000

/** About when the last ice age ended (10,000 BCE) and the climate became much like today's. */
export const HOLOCENE_START_YEAR = -9999

/** Dates from here on, the year 10,000, aren't on offer: no layer has anything to say about them. */
export const YEAR_LIMIT = 10_000

/**
 * Historical mode: 4000 BCE up to the present, with more of the track for
 * recent times, where steps are finer (`timeStep`). The slider stops at now;
 * a future date can still be typed in (or come from a link).
 */
export const historicalScale: TimeScale = piecewiseScale(() => [
  [0, HISTORICAL_MIN_YEAR],
  [0.3, 0],
  [0.55, 1400],
  [0.72, 1700],
  [0.88, 1900],
  [0.96, 2000],
  [1, nowYear()],
])

/**
 * Pre-history: 4 million years ago to the year before history begins, with
 * more of the track the nearer it comes, as the finds do.
 */
export const prehistoricScale: TimeScale = piecewiseScale(() => [
  [0, PREHISTORY_MIN_YEAR],
  [0.2, maToYear(1)],
  [0.4, BP_REFERENCE_YEAR - 300_000],
  [0.7, BP_REFERENCE_YEAR - 50_000],
  [0.85, BP_REFERENCE_YEAR - 20_000],
  [1, HISTORICAL_MIN_YEAR - 1],
])

/**
 * The deep-time slider's far end, and the oldest moment there is: the
 * deep-time maps (src/deeptime/) begin at the start of the Cambrian.
 */
export const GEO_MAX_MA = 540
/** Where deep time opens: the end of the Cretaceous, when the dinosaurs died out. */
export const DEEP_TIME_DEFAULT_MA = 66

/** The earliest year that can be shown (typed in, or in a link). */
export const DEEP_TIME_MIN_YEAR = maToYear(GEO_MAX_MA)

/** Deep time's last year, the one before pre-history begins: they never overlap. */
export const DEEP_TIME_MAX_YEAR = PREHISTORY_MIN_YEAR - 1

/**
 * Which the year belongs to: deep time until 4 million years ago, then
 * pre-history, and history from 4000 BCE. The mode follows the year, so the slider, the map's layers and
 * a shared link always agree; the toggle is the way from one to the other.
 */
export function timeModeOf(year: number): TimeMode {
  if (year < PREHISTORY_MIN_YEAR) return 'geologic'
  return year < HISTORICAL_MIN_YEAR ? 'prehistoric' : 'historical'
}

/**
 * Geologic mode: linear from 540 Ma (left) to the year before pre-history begins
 * (right). The maps behind it come every ~5 Myr, so each stretch of the slider
 * shows as much change as any other, and the periods get room in proportion to
 * their length.
 */
export const geologicScale: TimeScale = {
  toYear(position) {
    return DEEP_TIME_MIN_YEAR + clamp(position, 0, 1) * (DEEP_TIME_MAX_YEAR - DEEP_TIME_MIN_YEAR)
  },
  toPosition(year) {
    const y = clamp(year, DEEP_TIME_MIN_YEAR, DEEP_TIME_MAX_YEAR)
    return (y - DEEP_TIME_MIN_YEAR) / (DEEP_TIME_MAX_YEAR - DEEP_TIME_MIN_YEAR)
  },
}

export function scaleFor(mode: TimeMode): TimeScale {
  if (mode === 'geologic') return geologicScale
  return mode === 'prehistoric' ? prehistoricScale : historicalScale
}
