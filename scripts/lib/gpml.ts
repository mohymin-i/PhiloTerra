/**
 * Reads the parts of a GPlates GPML feature collection the deep-time build
 * needs: each feature's plate id, valid time and polygon rings. GPML writes
 * coordinates as "lat lon" pairs; times are Ma, with distantPast and
 * distantFuture for open ends.
 */
import type { PlatePolygon, Ring } from '../../src/deeptime/polygons.ts'

function time(text: string | undefined): number {
  if (text === undefined) throw new Error('A feature has no valid time')
  if (text.endsWith('distantPast')) return Infinity
  if (text.endsWith('distantFuture')) return -Infinity
  const t = Number(text)
  if (!Number.isFinite(t)) throw new Error(`Unreadable time: ${text}`)
  return t
}

export function parsePlatePolygons(gpml: string): PlatePolygon[] {
  const out: PlatePolygon[] = []
  for (const f of gpml.split('<gml:featureMember>').slice(1)) {
    const rings: Ring[] = []
    for (const m of f.matchAll(/<gml:posList[^>]*>([^<]*)</g)) {
      const v = m[1].trim().split(/\s+/).map(Number)
      if (v.length % 2 || v.some((x) => !Number.isFinite(x))) throw new Error('Unreadable posList')
      const ring: Ring = []
      for (let i = 0; i < v.length; i += 2) ring.push([v[i], v[i + 1]])
      rings.push(ring)
    }
    // Line features (a couple of stray boundaries) aren't plates.
    if (!f.includes('<gml:Polygon')) continue
    const plate = /<gpml:reconstructionPlateId>[\s\S]*?<gpml:value>(\d+)<\/gpml:value>/.exec(f)?.[1]
    if (plate === undefined) throw new Error('A polygon has no plate id')
    const times = [...f.matchAll(/<gml:timePosition[^>]*>([^<]*)</g)].map((m) => m[1].trim())
    out.push({ plate: Number(plate), begin: time(times[0]), end: time(times[1]), rings })
  }
  return out
}
