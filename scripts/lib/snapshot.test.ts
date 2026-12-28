import { expect, it } from 'vitest'
import { changedNames, cleanText } from './snapshot.ts'

it('takes out what a terminal obeys or hides a name, and nothing else', () => {
  expect(cleanText('\u001b[2JNiki\u202e Lauda\u0007')).toBe('[2JNiki Lauda')
  expect(cleanText('Nukuʻalofa, São Tomé, 東京')).toBe('Nukuʻalofa, São Tomé, 東京')
})

it('lists what was renamed, and refuse a build that lost much', () => {
  const before = new Map([
    [1, 'Niki Lauda'],
    [2, 'Oslo'],
  ])
  const after = new Map([
    [1, 'Niki pls'],
    [2, 'Oslo'],
    [3, 'Kyoto'],
  ])
  expect(changedNames('people', before, after)).toContain(
    '1 changed since the last build, to check for vandalism:\n  Niki Lauda → Niki pls (1)',
  )
  expect(() => changedNames('people', before, new Map([[2, 'Oslo']]))).toThrow(/only 1 where 2/)
  expect(() => changedNames('people', new Map(), new Map())).not.toThrow()
})
