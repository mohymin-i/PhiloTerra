import { ALEXANDER } from './alexander'
import { AMERICAN_REVOLUTION } from './americanRevolution'
import { BANTU } from './bantu'
import { BLACK_DEATH } from './blackDeath'
import { BRONZE_AGE_COLLAPSE } from './bronzeAge'
import { CAESAR } from './caesar'
import { CIVIL_RIGHTS } from './civilRights'
import { CIVIL_WAR_PRELUDE } from './civilWarPrelude'
import { GREAT_MIGRATION } from './greatMigration'
import { HAITI } from './haiti'
import { HAN_FALL } from './hanFall'
import { INDUSTRY } from './industry'
import { LATIN_AMERICA } from './latinAmerica'
import { MUGHALS } from './mughals'
import { POLYNESIA } from './polynesia'
import { QIN } from './qin'
import { ROME } from './rome'
import { SENGOKU } from './sengoku'
import { SILVER } from './silver'
import { SLAVE_TRADE } from './slaveTrade'
import { SULLA } from './sulla'
import type { Story } from './types'
import { VOTES } from './votes'

/** The stories, in the order the menu lists them: by when they start. */
export const STORIES: readonly Story[] = [
  BANTU,
  BRONZE_AGE_COLLAPSE,
  HAITI,
  HAN_FALL,
  LATIN_AMERICA,
  MUGHALS,
  POLYNESIA,
  QIN,
  SENGOKU,
  ALEXANDER,
  SULLA,
  CAESAR,
  ROME,
  BLACK_DEATH,
  SLAVE_TRADE,
  SILVER,
  AMERICAN_REVOLUTION,
  INDUSTRY,
  CIVIL_WAR_PRELUDE,
  VOTES,
  CIVIL_RIGHTS,
  GREAT_MIGRATION,
].sort((a, b) => a.steps[0].when - b.steps[0].when)
