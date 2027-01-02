import { ALEXANDER } from './alexander'
import { BLACK_DEATH } from './blackDeath'
import { CAESAR } from './caesar'
import { CIVIL_RIGHTS } from './civilRights'
import { INDUSTRY } from './industry'
import { SILVER } from './silver'
import { SLAVE_TRADE } from './slaveTrade'
import { SULLA } from './sulla'
import type { Story } from './types'
import { VOTES } from './votes'

/** The stories, in the order the menu lists them: by when they start. */
export const STORIES: readonly Story[] = [
  ALEXANDER,
  SULLA,
  CAESAR,
  BLACK_DEATH,
  SLAVE_TRADE,
  SILVER,
  INDUSTRY,
  VOTES,
  CIVIL_RIGHTS,
].sort((a, b) => a.steps[0].when - b.steps[0].when)
