import { expect, it } from 'vitest'

// Vitest hands CSS imports over empty, so read the file itself. The app's types
// leave Node's out.
const fs = (
  globalThis as unknown as {
    process: {
      getBuiltinModule(id: 'node:fs'): { readFileSync(path: URL, encoding: 'utf8'): string }
    }
  }
).process.getBuiltinModule('node:fs')

// The build minifies CSS with lightningcss, which keeps only the last of a
// property and its -webkit- copy, and Chrome ignores some prefixed ones (such
// as -webkit-backdrop-filter): so in each rule the prefixed copy comes first.
it('writes each -webkit- copy before its standard property', () => {
  const css = fs.readFileSync(new URL('./index.css', import.meta.url), 'utf8')
  const code = css.replace(/\/\*[\s\S]*?\*\//g, '')
  expect(code).toContain('-webkit-backdrop-filter')
  const late: string[] = []
  for (const [, body] of code.matchAll(/\{([^{}]*)\}/g)) {
    const standard = new Set<string>()
    for (const [, prefix, name] of body.matchAll(/(?:^|;)\s*(-webkit-)?([a-z-]+)\s*:/g)) {
      if (!prefix) standard.add(name)
      else if (standard.has(name)) late.push(`-webkit-${name}`)
    }
  }
  expect(late).toEqual([])
})

/** The spacing scale (index.css, :root), in px; 40 clears a control (--control-h). */
const SPACING = [0, 2, 4, 8, 12, 16, 24, 40]

it('keeps every padding, margin and gap on the spacing scale', () => {
  const css = fs.readFileSync(new URL('./index.css', import.meta.url), 'utf8')
  const lengths = [...css.matchAll(/^\s+(?:padding|margin|(?:row-|column-)?gap)[a-z-]*:[^;]+;/gm)]
    .map(([declaration]) => declaration.trim())
    // Lengths worked out from other sizes are left alone.
    .filter((declaration) => !declaration.includes('calc('))
  expect(lengths.length).toBeGreaterThan(100)
  const off = lengths.filter((declaration) =>
    [...declaration.matchAll(/([\d.]+)px/g)].some(([, px]) => !SPACING.includes(Number(px))),
  )
  expect(off).toEqual([])
})
