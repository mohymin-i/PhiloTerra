import { describe, expect, it } from 'vitest'
import {
  dateToYear,
  formatClock,
  formatYear,
  fromJulianCalendar,
  DEEP_TIME_MAX_YEAR,
  geologicScale,
  prehistoricScale,
  PREHISTORY_MIN_YEAR,
  HISTORICAL_MIN_YEAR,
  timeModeOf,
  gregorianYear,
  historicalScale,
  isoDate,
  maToYear,
  nowYear,
  parseYearInput,
  snapToStep,
  stepTime,
  timeStep,
  withinDaysOfNow,
  yearToDate,
  yearToMa,
} from './time'

describe('date <-> decimal year', () => {
  it('round-trips modern dates', () => {
    const d = new Date(Date.UTC(2024, 3, 8, 18, 17))
    expect(yearToDate(dateToYear(d))!.getTime()).toBeCloseTo(d.getTime(), -2)
  })

  it('maps the start of a year to an integer', () => {
    expect(dateToYear(new Date(Date.UTC(1492, 0, 1)))).toBe(1492)
  })

  it('handles BCE (astronomical year numbering)', () => {
    const d = yearToDate(-43)!
    expect(d.getUTCFullYear()).toBe(-43)
    expect(dateToYear(d)).toBe(-43)
  })

  it('returns null outside the JS Date range', () => {
    expect(yearToDate(maToYear(66))).toBeNull()
  })
})

describe('formatting and parsing', () => {
  it('formats across scales', () => {
    expect(formatYear(-43)).toBe('44 BCE')
    expect(formatYear(0)).toBe('1 BCE')
    expect(formatYear(1)).toBe('1')
    expect(formatYear(800.5)).toBe('800')
    expect(formatYear(1492)).toBe('January 1492')
    expect(formatYear(gregorianYear(1969, 7, 16))).toBe('1969-07-16')
    expect(formatYear(maToYear(66))).toBe('66 Ma')
    expect(formatYear(maToYear(2.5))).toBe('2.50 Ma')
    expect(formatYear(1950 - 50_000)).toBe('50,000 years ago')
  })

  it('parses user input', () => {
    expect(parseYearInput('1492')).toBe(1492)
    expect(parseYearInput('44 BCE')).toBe(-43)
    expect(parseYearInput('44 bc')).toBe(-43)
    expect(parseYearInput('-43')).toBe(-43)
    expect(parseYearInput('66 Ma')).toBe(maToYear(66))
    expect(parseYearInput('20 ka')).toBe(1950 - 20_000)
    expect(Math.floor(parseYearInput('2024-04-08')!)).toBe(2024)
    expect(parseYearInput('soon')).toBeNull()
  })

  it('parses eras before or after, with dots and thousands', () => {
    expect(parseYearInput('1,000 B.C.')).toBe(-999)
    expect(parseYearInput('3400 b.c.e.')).toBe(-3399)
    expect(parseYearInput('AD 79')).toBe(79)
    expect(parseYearInput('79 A.D.')).toBe(79)
    expect(parseYearInput('800 CE')).toBe(800)
  })

  it('knows there was no year 0', () => {
    for (const text of ['0', '0 BCE', '0 CE', '-0', '0000-01-01', 'March 0']) {
      expect(parseYearInput(text)).toBeNull()
    }
  })

  it('parses months and days written out', () => {
    expect(parseYearInput('March 1492')).toBe(gregorianYear(1492, 3, 1, 0))
    expect(parseYearInput('1492-03')).toBe(gregorianYear(1492, 3, 1, 0))
    const launch = gregorianYear(1969, 7, 16)
    for (const text of ['16 July 1969', 'July 16, 1969', 'jul 16 1969', '16th July 1969']) {
      expect(parseYearInput(text)).toBe(launch)
    }
    expect(parseYearInput('15 March 44 BCE')).toBe(gregorianYear(-43, 3, 15))
    for (const text of ['30 February 2024', '16 Juli 1969', '16 1969', 'ju 1969', '1 May 2 1969']) {
      expect(parseYearInput(text)).toBeNull()
    }
  })

  it('reads back every label it writes', () => {
    for (const year of [-3399, -43, 79, 800, gregorianYear(1492, 10, 1, 0), 1969.54, 2026.9]) {
      const label = formatYear(year)
      expect(formatYear(parseYearInput(label)!)).toBe(label)
    }
  })

  it('parses ISO dates in years 0–99 as antiquity, and rejects impossible dates', () => {
    expect(Math.floor(parseYearInput('0079-08-24')!)).toBe(79)
    expect(parseYearInput('2024-02-30')).toBeNull()
    expect(parseYearInput('2024-13-01')).toBeNull()
  })

  it('converts Julian-calendar dates to Gregorian', () => {
    const gregorian = (y: number) => yearToDate(y)!.toISOString().split('T')[0]
    // The 1582 switch: Julian 4 October was followed by Gregorian 15 October.
    expect(gregorian(fromJulianCalendar(1582, 10, 5))).toBe('1582-10-15')
    expect(gregorian(fromJulianCalendar(1453, 5, 29))).toBe('1453-06-07')
    // The calendars agree from 1 March 200 to 28 February 300.
    expect(gregorian(fromJulianCalendar(250, 6, 1))).toBe('0250-06-01')
    // The Ides of March, 44 BCE, was 13 March in the extended Gregorian calendar.
    expect(gregorian(fromJulianCalendar(-43, 3, 15))).toBe('-000043-03-13')
  })

  it('formats clock times, 24-hour by default', () => {
    expect(formatClock(6 * 60 + 5)).toBe('06:05')
    expect(formatClock(18 * 60 + 5)).toBe('18:05')
    expect(formatClock(1439.6)).toBe('00:00')
    expect(formatClock(0, '12h')).toBe('12:00 AM')
    expect(formatClock(12 * 60, '12h')).toBe('12:00 PM')
    expect(formatClock(18 * 60 + 5, '12h')).toBe('6:05 PM')
  })

  it('builds Gregorian dates, including years 0–99 and BCE', () => {
    expect(isoDate(yearToDate(gregorianYear(79, 10, 24))!)).toBe('0079-10-24')
    expect(yearToDate(gregorianYear(-43, 3, 13, 10))!.toISOString()).toBe(
      '-000043-03-13T10:00:00.000Z',
    )
  })

  it('tells whether a year is within some days of now', () => {
    expect(withinDaysOfNow(nowYear() + 2 / 365.25, 3)).toBe(true)
    expect(withinDaysOfNow(nowYear() - 4 / 365.25, 3)).toBe(false)
  })

  it('converts Ma both ways', () => {
    expect(yearToMa(maToYear(252))).toBeCloseTo(252)
  })
})

describe('slider scales', () => {
  it.each([historicalScale, prehistoricScale, geologicScale])(
    'are monotonic and invertible',
    (scale) => {
      let prev = -Infinity
      for (let p = 0; p <= 1; p += 0.05) {
        const y = scale.toYear(p)
        expect(y).toBeGreaterThan(prev)
        expect(scale.toPosition(y)).toBeCloseTo(p, 6)
        prev = y
      }
    },
  )

  it('historical scale spans 4000 BCE to the present, not beyond', () => {
    expect(formatYear(historicalScale.toYear(0))).toBe('4000 BCE')
    expect(historicalScale.toYear(1)).toBe(nowYear())
    // Typed dates beyond either end sit at the slider's ends.
    expect(historicalScale.toPosition(3000)).toBe(1)
    expect(historicalScale.toPosition(-7999)).toBe(0)
  })

  it('geologic scale spans 540 Ma to where pre-history begins, evenly', () => {
    expect(yearToMa(geologicScale.toYear(0))).toBeCloseTo(540)
    expect(geologicScale.toPosition(maToYear(700))).toBeCloseTo(0)
    expect(geologicScale.toYear(1)).toBe(DEEP_TIME_MAX_YEAR)
    expect(geologicScale.toPosition(nowYear())).toBe(1)
    // Linear in time: 272 Ma is half way.
    expect(geologicScale.toPosition(maToYear(272))).toBeCloseTo(0.5, 4)
  })

  it('keep deep time, pre-history and history apart, each in its own mode', () => {
    expect(timeModeOf(geologicScale.toYear(1))).toBe('geologic')
    expect(timeModeOf(geologicScale.toYear(0))).toBe('geologic')
    expect(timeModeOf(HISTORICAL_MIN_YEAR)).toBe('historical')
    expect(timeModeOf(historicalScale.toYear(0))).toBe('historical')
    expect(timeModeOf(historicalScale.toYear(1))).toBe('historical')
    expect(timeModeOf(prehistoricScale.toYear(0))).toBe('prehistoric')
    expect(timeModeOf(prehistoricScale.toYear(1))).toBe('prehistoric')
    expect(timeModeOf(-7999)).toBe('prehistoric') // Doggerland's old links
    expect(DEEP_TIME_MAX_YEAR).toBe(PREHISTORY_MIN_YEAR - 1)
    expect(formatYear(HISTORICAL_MIN_YEAR)).toBe('4000 BCE')
  })
})

describe('pre-history', () => {
  const ago = (n: number) => 1950 - n

  it('is labelled in years ago, which can be typed back', () => {
    expect(formatYear(ago(50_000))).toBe('50,000 years ago')
    expect(formatYear(ago(1_800_000))).toBe('1.80 Ma')
    expect(formatYear(-7999)).toBe('8000 BCE')
    expect(parseYearInput('50,000 years ago')).toBe(ago(50_000))
    expect(parseYearInput('50 thousand years ago')).toBe(ago(50_000))
    expect(parseYearInput('1.8 million years ago')).toBe(ago(1_800_000))
  })

  it('snaps to round numbers, coarser further back, inside its own range', () => {
    expect(formatYear(snapToStep(-8030))).toBe('8000 BCE')
    expect(formatYear(snapToStep(ago(41_300)))).toBe('41,000 years ago')
    expect(formatYear(snapToStep(ago(327_000)))).toBe('330,000 years ago')
    for (const p of [0, 0.1, 0.5, 0.9, 1]) {
      expect(timeModeOf(snapToStep(prehistoricScale.toYear(p)))).toBe('prehistoric')
    }
  })

  it('steps the whole way through in both directions without sticking', () => {
    for (const direction of [1, -1] as const) {
      const [start, end] = direction > 0 ? [0, 1] : [1, 0]
      const last = snapToStep(prehistoricScale.toYear(end))
      let year = snapToStep(prehistoricScale.toYear(start))
      let steps = 0
      while (year !== last) {
        const next = stepTime(year, direction)
        expect((next - year) * direction).toBeGreaterThan(0)
        year = next
        if (++steps > 1000) throw new Error('stuck')
      }
    }
  })
})

describe('time steps', () => {
  it('get coarser further back: days, months, years, decades', () => {
    expect(timeStep(1969.5)).toBe('day')
    expect(timeStep(1700)).toBe('day')
    expect(timeStep(1699.9)).toBe('month')
    expect(timeStep(1400)).toBe('month')
    expect(timeStep(1399.9)).toBe('year')
    expect(timeStep(1)).toBe('year')
    expect(timeStep(0.5)).toBe('decade') // 1 BCE
    expect(timeStep(-3999)).toBe('decade')
  })

  it('snap to the start of a month or year, or a round decade BCE; days keep their time', () => {
    const t = gregorianYear(1969, 7, 16, 13, 32)
    expect(snapToStep(t)).toBe(t)
    expect(isoDate(yearToDate(snapToStep(gregorianYear(1492, 10, 12)))!)).toBe('1492-10-01')
    expect(snapToStep(800.7)).toBe(800)
    expect(formatYear(snapToStep(-43))).toBe('40 BCE')
    expect(formatYear(snapToStep(-46))).toBe('50 BCE')
    expect(formatYear(snapToStep(0))).toBe('10 BCE') // 1 BCE is in the first decade
  })

  it('step one unit at a time, across the changes of resolution', () => {
    const label = (y: number, d: 1 | -1) => formatYear(stepTime(y, d))
    expect(label(gregorianYear(1969, 7, 16), 1)).toBe('1969-07-17')
    expect(label(gregorianYear(1700, 1, 1, 0), -1)).toBe('December 1699')
    expect(label(gregorianYear(1492, 12, 1, 0), 1)).toBe('January 1493')
    expect(label(gregorianYear(1400, 1, 1, 0), -1)).toBe('1399')
    expect(label(1399, 1)).toBe('January 1400')
    expect(label(1, -1)).toBe('10 BCE')
    expect(label(-9, 1)).toBe('1')
    expect(label(-39, -1)).toBe('50 BCE')
    expect(label(-3999, 1)).toBe('3990 BCE')
  })
})
