/**
 * Reads Cliopatria, the Seshat Global History Databank's map of the world's
 * states (see scripts/build-borders-data.ts), into records of polities and
 * of the groups they belonged to.
 */
import type { Feature, MultiPolygon, Polygon } from 'geojson'

/** Cliopatria's years count BCE as negative with no year 0; the app's are astronomical (0 = 1 BCE). */
const astronomical = (year: number) => (year < 0 ? year + 1 : year)

/** A polity's borders for a span of years. */
export interface Row {
  name: string
  /** Decimal astronomical years: from `from` to just before `until`. */
  from: number
  until: number
  wiki: string | null
  /** The groups it belongs to (their names, in brackets). */
  groups: string[]
  geometry: Polygon | MultiPolygon
  /** Put there by a correction: it wins wherever it overlaps Cliopatria's own records. */
  over?: boolean
  /** Kept only where this shape is. */
  only?: MultiPolygon
}

/**
 * A group of polities for a span of years: an empire, kingdom or
 * confederation made of them (POLITY), or an alliance or a nominal
 * overlordship between them (RELATION).
 */
export interface Group {
  name: string
  type: 'POLITY' | 'RELATION'
  from: number
  until: number
  wiki: string | null
  members: string[]
  /** Groups this one belongs to in turn. */
  groups: string[]
}

/** Cliopatria's polities (rows without components) and groups (rows made of others). */
export function readCliopatria(text: string): { rows: Row[]; groups: Group[] } {
  const source = JSON.parse(text) as {
    features: Feature<
      Polygon | MultiPolygon | null,
      {
        Name: string
        FromYear: number
        ToYear: number
        Type: 'POLITY' | 'RELATION'
        Wikipedia: string
        Components: string
        MemberOf: string
      }
    >[]
  }
  const rows: Row[] = []
  const groups: Group[] = []
  const list = (value: string) => (value ? value.split(';') : [])
  for (const { properties: p, geometry } of source.features) {
    const span = { from: astronomical(p.FromYear), until: astronomical(p.ToYear) + 1 }
    const wiki = wikiTitle(p.Wikipedia)
    if (p.Components) {
      // A group: its members' rows carry the shapes.
      const { Name: name, Type: type } = p
      groups.push({
        name,
        type,
        ...span,
        wiki,
        members: list(p.Components),
        groups: list(p.MemberOf),
      })
      continue
    }
    if (!geometry) throw new Error(`${p.Name} (${p.FromYear}–${p.ToYear}) has no shape`)
    rows.push({ name: p.Name, ...span, wiki, groups: list(p.MemberOf), geometry })
  }
  const names = new Set(groups.map((g) => g.name))
  for (const { name, groups: of } of [...rows, ...groups]) {
    for (const g of of) if (!names.has(g)) throw new Error(`${name}: unknown group ${g}`)
  }
  return { rows, groups }
}

/**
 * Cliopatria's Wikipedia field as an English Wikipedia title. A few are
 * links to another language's Wikipedia instead, kept as an interlanguage
 * title ("id:Kesultanan Sambaliung"), which English Wikipedia sends on.
 */
export function wikiTitle(value: string): string | null {
  const text = value.trim()
  const link = /^(?:https?:\/\/)?([a-z-]+)\.wikipedia\.org\/wiki\/(.+)$/.exec(text)
  if (!link) return text || null
  const title = decodeURIComponent(link[2]).replace(/_/g, ' ')
  return link[1] === 'en' ? title : `${link[1]}:${title}`
}
