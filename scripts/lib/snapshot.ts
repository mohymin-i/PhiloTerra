/**
 * Care with text from open databases, which anyone can edit: cleaning it, and
 * comparing a new build with the data shipped now, so that vandalism or a cut-off
 * answer is noticed before it is published.
 */

/**
 * Text without control characters, or the marks that turn the direction of
 * what follows them: a terminal obeys the first, and both can disguise a name.
 */
export const cleanText = (text: string): string =>
  // oxlint-disable-next-line no-control-regex -- they are what it is for
  text.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, '')

/** Most of the data that may go missing between two builds. */
const MOST_LOST = 0.1
const LISTED = 100

/**
 * Throws if a new build has lost much of what is shipped, and returns what is
 * now called something else, for the log. Both are names by id; `after` with
 * the most notable first. (To build afresh, delete the shipped files.)
 */
export function changedNames(
  what: string,
  before: ReadonlyMap<number | string, string>,
  after: ReadonlyMap<number | string, string>,
): string {
  if (after.size < before.size * (1 - MOST_LOST))
    throw new Error(
      `${what}: only ${after.size} where ${before.size} are shipped; is the source's answer whole?`,
    )
  const renamed = [...after].filter(([id, name]) => before.has(id) && before.get(id) !== name)
  const listed = renamed.slice(0, LISTED).map(([id, name]) => `${before.get(id)} → ${name} (${id})`)
  const more = renamed.length - listed.length
  return `${what}: ${renamed.length} changed since the last build, to check for vandalism${
    listed.length ? `:\n  ${listed.join('\n  ')}` : ''
  }${more > 0 ? `\n  and ${more} less notable` : ''}`
}
