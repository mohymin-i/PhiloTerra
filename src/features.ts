/**
 * Features that are built but not released yet ("on the shelf"). Their code
 * and tests stay in place; set the flag to true to ship one.
 */

/**
 * Deep time: the Deep time slider (500 Ma to 10 ka, earlier dates typed in
 * with an accuracy warning) and the "Continents in deep time" layer. While
 * shelved, the Deep time button, the layer, its Explore trips, and dates
 * before 10,000 BCE (typed in or in links) are all unavailable.
 */
export const DEEP_TIME_RELEASED = false

/**
 * Invented worlds (src/worlds/): made-up planets to watch geology happen on.
 * They are being built in stages, so for now they show in the dev server
 * only; production builds leave out the Explore entry and ignore #w= links.
 */
export const WORLDS_RELEASED: boolean = import.meta.env.DEV
