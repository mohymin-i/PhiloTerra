import { ALEXANDER } from './alexander'
import { BLACK_DEATH } from './blackDeath'
import { CIVIL_RIGHTS } from './civilRights'
import { SLAVE_TRADE } from './slaveTrade'
import type { Story } from './types'

/** The stories, in the order the menu lists them: by when they start. */
export const STORIES: readonly Story[] = [ALEXANDER, BLACK_DEATH, SLAVE_TRADE, CIVIL_RIGHTS].sort(
  (a, b) => a.steps[0].when - b.steps[0].when,
)
