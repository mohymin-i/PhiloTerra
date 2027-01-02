/**
 * Applies the corrections of borderCorrections.ts to Cliopatria's records,
 * before scripts/build-borders-data.ts turns them into a mosaic per period.
 *
 * Cliopatria redraws the world at about 500 sampled years, so a change that
 * fell between two of them shows up years late (Ghana's independence in 1958,
 * the French Fourth Republic in 1945), and some records carry the wrong name.
 * Nearly every correction gives a shape that Cliopatria already has the right
 * name and dates; only a shape it can't hold (West Berlin) is drawn.
 */
import type { MultiPolygon, Position } from 'geojson'
import { bbox, boxesOverlap, inRing, polygonParts, type Box } from '../../src/lib/polygons.ts'
import type { Group, Row } from './cliopatria.ts'

/** An astronomical year (its start), or a Gregorian date (00:00 UTC). */
export type When = number | `${number}-${number}-${number}`

/** The shape of a record in a given year. */
export type Shape = readonly [name: string, year: number]

/** Records whose shapes together make an area, or an outline (a closed ring of [lon, lat]) drawn for it. */
export type Area = readonly Shape[] | { outline: readonly (readonly [number, number])[] }

/** One state's records under another name, for a while. */
export interface Rename {
  name: string
  to: string
  from: When
  until: When
  /** Only the separate pieces of land whose middle lies in this box. */
  within?: Box
}

/**
 * Pieces of land a state's records hold by mistake (Cliopatria's stray squares,
 * far from it), cut out of its neighbours' land. Each goes back to the polity
 * nearest it, which is the one round its hole; one nearer the state's own land
 * than any other polity stays the state's.
 */
export interface Stray {
  name: string
  from: When
  until: When
  /** The separate pieces whose middle lies in this box. */
  within: Box
}

/** How far, in km, a stray piece may lie from the polity it goes back to. */
const STRAY_REACH_KM = 30

/** One state taking another's place, shown at the wrong time. */
export type Succession = readonly [from: string, to: string, when: When]

/** A shape shown in years Cliopatria doesn't draw it for, over whatever it has there. */
export interface Hold {
  /** The records whose shapes together make it, or an outline drawn for it. */
  shape: Area
  /** The name to show it under (the first record's own, unless given). */
  as?: string
  from: When
  until: When
  /** Only the separate pieces of land whose middle lies in this box. */
  within?: Box
  /** Only where these shapes, or this outline, are. */
  only?: Area
}

/** A league or federation of states drawn one by one, or a tie between them. */
export interface League {
  /** What the panel says of each member, e.g. "Member of the German Confederation". */
  tie: string
  from: When
  until: When
  members: readonly string[]
}

/** A state's records drawn too wide for a while: kept only where these shapes are. */
export interface Trim {
  name: string
  from: When
  until: When
  /** Null when the state wasn't there yet, or any more: its records are left out. */
  only: Area | null
}

/** What to say about a polity Cliopatria has no record of. */
export interface Details {
  /** Its English Wikipedia article. */
  wiki: string
  /** Cliopatria's groups it belonged to, in brackets. */
  groups?: string[]
}

export interface Corrections {
  strays: readonly Stray[]
  trims: readonly Trim[]
  renames: readonly Rename[]
  successions: readonly Succession[]
  /** New states: the first shape Cliopatria draws holds from this date, not from its next sampled year. */
  beginnings: readonly (readonly [name: string, when: When])[]
  holds: readonly Hold[]
  leagues: readonly League[]
  added: Readonly<Record<string, Details>>
  /** Names worded or spelled wrongly, or that need an article, throughout. */
  respelled: Readonly<Record<string, { name?: string; wiki?: string }>>
}

/** How far, in years, from its true date Cliopatria may show a change: beyond it, a table entry is a mistake. */
const reach = (year: number) => (year < -500 ? 200 : year < 1400 ? 60 : 30)

/**
 * The decimal year a date starts, as src/time/time.ts works it out (00:00
 * UTC), cut to five decimals, about five minutes.
 */
export function startOf(when: When): number {
  if (typeof when === 'number') return when
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(when)
  if (!m) throw new Error(`Not a date: ${when}`)
  const [year, month, day] = m.slice(1).map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day)
    throw new Error(`No such day: ${when}`)
  const start = Date.UTC(year, 0, 1)
  const decimal = year + (date.getTime() - start) / (Date.UTC(year + 1, 0, 1) - start)
  return Math.floor(decimal * 1e5) / 1e5
}

const multi = (parts: Position[][][]): MultiPolygon => ({
  type: 'MultiPolygon',
  coordinates: parts,
})

/** Whether the middle of a piece of land lies in a box. */
function middleIn([outer]: Position[][], [west, south, east, north]: Box): boolean {
  const [w, s, e, n] = bbox(outer)
  const [x, y] = [(w + e) / 2, (s + n) / 2]
  return x >= west && x <= east && y >= south && y <= north
}

/** The records a correction concerns cut at the years they cross, so it can take part of their span. */
function splitAt<T extends { from: number; until: number }>(
  rows: T[],
  years: number[],
  concerns: (row: T) => boolean,
): T[] {
  return rows.flatMap((row) => {
    if (!concerns(row)) return [row]
    const cuts = years.filter((y) => row.from < y && y < row.until).sort((a, b) => a - b)
    if (!cuts.length) return [row]
    const edges = [row.from, ...cuts, row.until]
    return edges.slice(1).map((until, i) => ({ ...row, from: edges[i], until }))
  })
}

/** Each part's outline box, kept per geometry (records split in time share theirs). */
const partBoxes = new WeakMap<object, Box[]>()
function boxesOf(geometry: Row['geometry']): Box[] {
  let boxes = partBoxes.get(geometry)
  if (!boxes)
    partBoxes.set(geometry, (boxes = polygonParts(geometry).map(([outer]) => bbox(outer))))
  return boxes
}

/** How far a point is from a polity's land, in km: 0 inside its outline (holes count as inside). */
function distanceKm([x, y]: Position, parts: Position[][][], boxes: Box[]): number {
  const kx = Math.cos((y * Math.PI) / 180)
  let best = Infinity
  parts.forEach(([outer], i) => {
    const [w, s, e, n] = boxes[i]
    if (Math.max(w - x, x - e, 0) * kx * 111 > best || Math.max(s - y, y - n, 0) * 111 > best)
      return
    if (inRing(x, y, outer)) best = 0
    for (let j = 1; j < outer.length && best > 0; j++) {
      const [x1, y1] = outer[j - 1]
      const [dx, dy] = [(outer[j][0] - x1) * kx, outer[j][1] - y1]
      const t = Math.max(
        0,
        Math.min(1, ((x - x1) * kx * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)),
      )
      best = Math.min(best, Math.hypot((x - x1) * kx - t * dx, y - y1 - t * dy) * 111)
    }
  })
  return best
}

function returnStrays(rows: Row[], { name, from, until, within }: Stray): Row[] {
  const [a, b] = [startOf(from), startOf(until)]
  const reach = STRAY_REACH_KM / 111 + 0.5
  const near: Box = [within[0] - reach, within[1] - reach, within[2] + reach, within[3] + reach]
  const neighbours = rows.filter(
    (r) =>
      r.name !== name &&
      r.from < b &&
      a < r.until &&
      boxesOf(r.geometry).some((x) => boxesOverlap(x, near)),
  )
  // Cut where a neighbour changes, so each piece of time has one set of neighbours.
  const cuts = [a, b, ...neighbours.flatMap((r) => [r.from, r.until])]
  /** What each neighbour record gets back, and when. */
  const gifts = new Map<Row, { from: number; until: number; parts: Position[][][] }[]>()
  let found = false
  const out = splitAt(rows, cuts, (r) => r.name === name).flatMap((row): Row[] => {
    if (row.name !== name || row.from < a || row.until > b) return [row]
    const parts = polygonParts(row.geometry)
    const own = parts.filter((p) => !middleIn(p, within))
    if (own.length === parts.length) return [row]
    found = true
    const ownBoxes = own.map(([outer]) => bbox(outer))
    const around = neighbours.filter((r) => r.from <= row.from && row.until <= r.until)
    const kept = [...own]
    for (const part of parts.filter((p) => middleIn(p, within))) {
      const [w, s, e, n] = bbox(part[0])
      const middle = [(w + e) / 2, (s + n) / 2]
      let owner: Row | null = null
      let best = distanceKm(middle, own, ownBoxes)
      for (const r of around) {
        const d = distanceKm(middle, polygonParts(r.geometry), boxesOf(r.geometry))
        if (d < best) [owner, best] = [r, d]
      }
      if (best > STRAY_REACH_KM)
        throw new Error(`${name} ${row.from}: nothing near the stray piece at ${middle.join(', ')}`)
      if (!owner) kept.push(part)
      else gifts.set(owner, [...(gifts.get(owner) ?? []), { ...row, parts: [part] }])
    }
    return kept.length ? [{ ...row, geometry: multi(kept) }] : []
  })
  if (!found)
    throw new Error(`${name} (${from} to ${until}): no stray land in ${within.join(', ')}`)
  // Each neighbour's record takes its pieces in (cut in time where they differ), so a correction
  // that reads its shape in a year still finds one record.
  return out.flatMap((row) => {
    const given = gifts.get(row)
    if (!given) return [row]
    return splitAt(
      [row],
      given.flatMap((g) => [g.from, g.until]),
      () => true,
    ).map((piece) => {
      const extra = given.filter((g) => g.from <= piece.from && piece.until <= g.until)
      if (!extra.length) return piece
      const parts = [...polygonParts(row.geometry), ...extra.flatMap((g) => g.parts)]
      return { ...piece, geometry: multi(parts) }
    })
  })
}

export function correct(
  source: { rows: Row[]; groups: Group[] },
  corrections: Corrections,
): { rows: Row[]; groups: Group[] } {
  const { strays, trims, renames, successions, beginnings, holds, leagues, added, respelled } =
    corrections

  // Stray pieces back to their neighbours first, so no correction takes them up with a record's shape.
  let rows = source.rows
  for (const stray of strays) rows = returnStrays(rows, stray)

  const original = new Map<string, Row[]>()
  for (const row of rows) {
    const list = original.get(row.name)
    if (list) list.push(row)
    else original.set(row.name, [row])
  }

  /** What to say about a polity of this name at this time: from its own record nearest in time. */
  const detailsOf = (name: string, year: number): { wiki: string | null; groups: string[] } => {
    if (added[name]) return { wiki: added[name].wiki, groups: added[name].groups ?? [] }
    const own = original.get(name)
    if (!own) throw new Error(`${name}: not in Cliopatria, and not described as added`)
    const distance = (r: Row) => Math.max(r.from - year, year - r.until, 0)
    const { wiki, groups } = own.reduce((a, b) => (distance(b) < distance(a) ? b : a))
    return { wiki, groups }
  }
  const called = (row: Row, name: string): Row => ({ ...row, name, ...detailsOf(name, row.from) })
  const shapeAt = ([name, year]: Shape) => {
    const row = original.get(name)?.find((r) => r.from <= year && year < r.until)
    if (!row) throw new Error(`${name}: no shape in ${year}`)
    return polygonParts(row.geometry)
  }

  const areaOf = (area: Area): Position[][][] =>
    'outline' in area ? [[area.outline.map(([x, y]) => [x, y])]] : area.flatMap(shapeAt)

  let groups = source.groups

  for (const { name, from, until, only } of trims) {
    const [a, b] = [startOf(from), startOf(until)]
    const inIt = (r: Row) => r.name === name && a <= r.from && r.until <= b
    rows = splitAt(rows, [a, b], (r) => r.name === name)
    if (!rows.some(inIt)) throw new Error(`${name} (${from} to ${until}): no record to trim`)
    if (!only) {
      rows = rows.filter((r) => !inIt(r))
      continue
    }
    const shape = multi(areaOf(only))
    rows = rows.map((r) => (inIt(r) ? { ...r, only: shape } : r))
  }

  // Records under the wrong name.
  for (const { name, to, from, until, within } of renames) {
    const [a, b] = [startOf(from), startOf(until)]
    let found = false
    rows = splitAt(rows, [a, b], (r) => r.name === name).flatMap((row) => {
      if (row.name !== name || row.from < a || row.until > b) return [row]
      const parts = polygonParts(row.geometry)
      const inside = within ? parts.filter((p) => middleIn(p, within)) : parts
      if (!inside.length) return [row]
      found = true
      const outside = within ? parts.filter((p) => !middleIn(p, within)) : []
      return [
        { ...called(row, to), geometry: multi(inside) },
        ...(outside.length ? [{ ...row, geometry: multi(outside) }] : []),
      ]
    })
    if (!found) throw new Error(`${name} (${from} to ${until}): no record to call ${to}`)
    // A group of the same name (an empire with its colonies) is renamed with it.
    if (!within && groups.some((g) => g.name === `(${name})` && g.from < b && a < g.until)) {
      const renamed = (r: Row | Group) =>
        r.from < a || r.until > b
          ? r.groups
          : r.groups.map((g) => (g === `(${name})` ? `(${to})` : g))
      const inIt = (r: Row | Group) => r.groups.includes(`(${name})`)
      groups = splitAt(groups, [a, b], (g) => g.name === `(${name})` || inIt(g)).map((g) => {
        const own = g.name === `(${name})` && g.from >= a && g.until <= b
        return {
          ...g,
          groups: renamed(g),
          ...(own ? { name: `(${to})`, wiki: detailsOf(to, a).wiki } : {}),
        }
      })
      rows = splitAt(rows, [a, b], inIt).map((row) => ({ ...row, groups: renamed(row) }))
    }
  }

  // Successions shown at the wrong time.
  for (const [a, b, when] of successions) {
    const date = startOf(when)
    const was = rows.filter((r) => r.name === a)
    const is = rows.filter((r) => r.name === b)
    // Where a's records stop for good, or for a while, and b's take over.
    const shown = is
      .map((r) => r.from)
      .filter((y) => was.some((r) => r.until === y) && !was.some((r) => r.from <= y && y < r.until))
      .sort((x, y) => Math.abs(x - date) - Math.abs(y - date))[0]
    if (shown === undefined || Math.abs(shown - date) > reach(date))
      throw new Error(`${a} to ${b}: no such change near ${when}`)
    if (date > shown && is.some((r) => r.from < shown && shown <= r.until))
      throw new Error(`${a} to ${b}: ${b} was already there before ${shown}`)
    if (shown === date) continue
    // Between the two dates, the old state's records are the new one's (shown late), or the reverse.
    const [old, now] = date < shown ? [a, b] : [b, a]
    const [from, until] = date < shown ? [date, shown] : [shown, date]
    // A group of the same name (an empire with its colonies) changes hands with it.
    const grouped = [a, b].every((n) => groups.some((g) => g.name === `(${n})`))
    const concerns = (r: Row) => r.name === old || (grouped && r.groups.includes(`(${old})`))
    rows = splitAt(rows, [from, until], concerns).map((row) => {
      if (row.from < from || row.until > until) return row
      const next = row.name === old ? called(row, now) : row
      return grouped && next.groups.includes(`(${old})`)
        ? { ...next, groups: next.groups.map((g) => (g === `(${old})` ? `(${now})` : g)) }
        : next
    })
    if (grouped) {
      groups = groups.map((g) =>
        g.name === `(${a})` && g.until === shown && g.from < date
          ? { ...g, until: date }
          : g.name === `(${b})` && g.from === shown && date < g.until
            ? { ...g, from: date }
            : g,
      )
    }
  }

  // Shapes shown for longer than Cliopatria draws them.
  const over: Row[] = []
  for (const { shape, as, from, until, within, only } of holds) {
    const [a, b] = [startOf(from), startOf(until)]
    const name = as ?? ('outline' in shape ? undefined : shape[0][0])
    if (!name) throw new Error(`An outline (${from} to ${until}) needs a name`)
    if (!(a < b)) throw new Error(`${name}: ${from} is not before ${until}`)
    const parts = areaOf(shape).filter((p) => !within || middleIn(p, within))
    if (!parts.length) throw new Error(`${name} (${from} to ${until}): no land there`)
    over.push({
      name,
      from: a,
      until: b,
      ...detailsOf(name, a),
      geometry: multi(parts),
      over: true,
      ...(only ? { only: multi(areaOf(only)) } : {}),
    })
  }
  for (const [name, when] of beginnings) {
    const date = startOf(when)
    const own = original.get(name) ?? []
    const first = own
      .filter((r) => r.until > date && !own.some((o) => o.until === r.from))
      .sort((x, y) => x.from - y.from)[0]
    if (!first || first.from < date || first.from - date > reach(date))
      throw new Error(`${name}: not first drawn soon after ${when}`)
    if (first.from > date) over.push({ ...first, from: date, until: first.from, over: true })
  }

  const ties = leagues.map(({ tie, from, until, members }): Group => ({
    name: tie,
    type: 'RELATION',
    from: startOf(from),
    until: startOf(until),
    wiki: null,
    members: [...members],
    groups: [],
  }))
  const respell = <T extends { name: string; wiki: string | null }>(r: T): T => {
    const fix = respelled[r.name]
    return fix ? { ...r, name: fix.name ?? r.name, wiki: fix.wiki ?? r.wiki } : r
  }
  return {
    rows: [...rows, ...over].map(respell),
    groups: [...groups, ...ties].map((g) => ({
      ...g,
      members: g.members.map((m) => respelled[m]?.name ?? m),
    })),
  }
}
