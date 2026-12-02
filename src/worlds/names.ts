/**
 * Made-up names. A new world's name is also its seed, so typing a name you
 * remember ("Cthonia") brings the same world back.
 */
import { seededRandom, type Random } from './random'

const ONSETS = [
  'b',
  'br',
  'c',
  'd',
  'dr',
  'f',
  'g',
  'h',
  'k',
  'kr',
  'l',
  'm',
  'n',
  'p',
  'r',
  's',
  'st',
  't',
  'th',
  'v',
  'z',
]
const VOWELS = ['a', 'e', 'i', 'o', 'u', 'ae', 'io', 'ea']
const CODAS = ['', '', '', 'n', 'r', 's', 'l', 'th', 'm']
const ENDINGS = ['a', 'is', 'on', 'ia', 'ar', 'us', 'el', 'or']

const pick = <T>(random: Random, list: readonly T[]): T => list[Math.floor(random() * list.length)]

/** A pronounceable name of two or three syllables, capitalised: "Thadris", "Kraelton". */
export function inventName(random: Random, short = false): string {
  const syllables = random() < 0.6 || short ? 1 : 2
  let name = ''
  for (let i = 0; i < syllables; i++) {
    name += pick(random, ONSETS) + pick(random, VOWELS) + pick(random, CODAS)
  }
  name += pick(random, ONSETS) + pick(random, ENDINGS)
  return name[0].toUpperCase() + name.slice(1)
}

/** A plate's name, of two syllables: the same all through a world's history (plates keep their numbers). */
export function plateName(seed: string, plate: number): string {
  return inventName(seededRandom(`${seed}/plate/${plate}`), true)
}
