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

/** Reference year for "before present" (BP), following the radiocarbon convention. */
export const BP_REFERENCE_YEAR = 1950

/** JS Date supports ±8.64e15 ms around 1970, which is about ±271,821 years. */
const MAX_DATE_YEAR = 271_820

export type TimeMode = 'historical' | 'geologic'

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

/** Converts a decimal astronomical year to a Date, or null if it is outside JS Date range. */
export function yearToDate(year: number): Date | null {
  if (!Number.isFinite(year) || Math.abs(year) > MAX_DATE_YEAR) return null
  const y = Math.floor(year)
  const start = startOfYearMs(y)
  const end = startOfYearMs(y + 1)
  return new Date(start + (year - y) * (end - start))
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
  const total = ((Math.round(minutes) % 1440) + 1440) % 1440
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

/** Millions of years before present, to an astronomical year. */
export function maToYear(ma: number): number {
  return BP_REFERENCE_YEAR - ma * 1e6
}

export function yearToMa(year: number): number {
  return (BP_REFERENCE_YEAR - year) / 1e6
}

/** Calendar label of the year alone, e.g. "44 BCE" or "1492". */
export function formatCalendarYear(year: number): string {
  const y = Math.floor(year)
  return y <= 0 ? `${1 - y} BCE` : `${y}`
}

/**
 * Human-readable label for any year. Deep time is shown in Ma (millions of
 * years ago) or ka (thousands of years ago), history in calendar years, and
 * dates near the present in full.
 */
export function formatYear(year: number): string {
  const bp = BP_REFERENCE_YEAR - year
  if (bp >= 1e6) {
    const ma = bp / 1e6
    return `${ma < 10 ? ma.toFixed(2) : ma.toFixed(0)} Ma`
  }
  if (bp >= 20_000) return `${(bp / 1000).toFixed(0)} ka`
  if (year >= 1000 && year < 10_000) {
    const d = yearToDate(year)
    if (d) return d.toISOString().slice(0, 10)
  }
  return formatCalendarYear(year)
}

/** Parses a calendar year typed by a user: "1492", "44 BCE", "-43", "2024-04-08", "66 Ma". */
export function parseYearInput(input: string): number | null {
  const s = input.trim().toLowerCase()
  let m = s.match(/^(\d+(?:\.\d+)?)\s*ma$/)
  if (m) return maToYear(Number(m[1]))
  m = s.match(/^(\d+(?:\.\d+)?)\s*ka$/)
  if (m) return BP_REFERENCE_YEAR - Number(m[1]) * 1000
  m = s.match(/^(\d+)\s*(bce|bc)$/)
  if (m) return 1 - Number(m[1])
  m = s.match(/^(\d+)\s*(ce|ad)?$/)
  if (m) return Number(m[1])
  m = s.match(/^-(\d+)$/)
  if (m) return -Number(m[1])
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (m) {
    const [year, month, day] = [Number(m[1]), Number(m[2]) - 1, Number(m[3])]
    // setUTCFullYear, unlike Date.UTC, keeps years 0–99 (Date.UTC makes them 1900–1999).
    const d = new Date(0)
    d.setUTCFullYear(year, month, day)
    d.setUTCHours(12, 0, 0, 0)
    // Reject dates that would roll over, such as 2024-02-30.
    return d.getUTCMonth() === month && d.getUTCDate() === day ? dateToYear(d) : null
  }
  return null
}

/** A mapping between slider position in [0, 1] and a year. */
export interface TimeScale {
  toYear(position: number): number
  toPosition(year: number): number
}

/** Piecewise-linear scale: more slider space for recent centuries. */
function piecewiseScale(points: ReadonlyArray<readonly [number, number]>): TimeScale {
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
  return {
    toYear(position) {
      const p = clamp(position, 0, 1)
      for (let i = 1; i < points.length; i++) {
        const [p0, y0] = points[i - 1]
        const [p1, y1] = points[i]
        if (p <= p1) return y0 + ((p - p0) / (p1 - p0)) * (y1 - y0)
      }
      return points[points.length - 1][1]
    },
    toPosition(year) {
      const y = clamp(year, points[0][1], points[points.length - 1][1])
      for (let i = 1; i < points.length; i++) {
        const [p0, y0] = points[i - 1]
        const [p1, y1] = points[i]
        if (y <= y1) return p0 + ((y - y0) / (y1 - y0)) * (p1 - p0)
      }
      return 1
    },
  }
}

/** Historical mode: 10,000 BCE through 3000 CE. */
export const historicalScale: TimeScale = piecewiseScale([
  [0, -10_000],
  [0.15, -3000],
  [0.35, 0],
  [0.6, 1500],
  [0.8, 1900],
  [0.9, 2000],
  [0.97, 2100],
  [1, 3000],
])

const GEO_MIN_MA = 0.01
const GEO_MAX_MA = 1000

/** Geologic mode: log scale from 1000 Ma (left) to 10 ka (right). */
export const geologicScale: TimeScale = {
  toYear(position) {
    const p = Math.min(1, Math.max(0, position))
    const logMa = Math.log10(GEO_MAX_MA) + p * (Math.log10(GEO_MIN_MA) - Math.log10(GEO_MAX_MA))
    return maToYear(10 ** logMa)
  },
  toPosition(year) {
    const ma = Math.min(GEO_MAX_MA, Math.max(GEO_MIN_MA, yearToMa(year)))
    return (
      (Math.log10(ma) - Math.log10(GEO_MAX_MA)) / (Math.log10(GEO_MIN_MA) - Math.log10(GEO_MAX_MA))
    )
  },
}

export function scaleFor(mode: TimeMode): TimeScale {
  return mode === 'geologic' ? geologicScale : historicalScale
}
