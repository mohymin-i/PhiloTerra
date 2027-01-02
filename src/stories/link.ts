/**
 * A story in the address: #story=alexander.7 is its seventh step. It stands
 * alone, in place of the view, moment and layers, which the step sets.
 */
import { STORIES } from './stories'
import type { Story } from './types'

export const storyHash = (story: Story, step: number) => `#story=${story.id}.${step + 1}`

/** The story and step (from 0) a hash names, 'unknown' if it names one there isn't, or null for none. */
export function storyFromHash(hash: string): { story: Story; step: number } | 'unknown' | null {
  const named = new URLSearchParams(hash.replace(/^#/, '')).get('story')
  if (named === null) return null
  const [, id, number] = /^([a-z-]+)(?:\.(\d{1,3}))?$/.exec(named) ?? []
  const story = STORIES.find((s) => s.id === id)
  const step = number === undefined ? 0 : Number(number) - 1
  return story && story.steps[step] ? { story, step } : 'unknown'
}
