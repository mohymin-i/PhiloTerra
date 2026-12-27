/**
 * The link behind the website's "Random moment" button, `app/#random`: it is
 * exchanged for the link of one of MOMENTS before anything reads it, so the app
 * opens on that moment directly, and the address is one that can be shared.
 */
import { writeUrlState } from '../state/url'
import { useBanner } from './banner'
import { destinationTarget } from './destinations'
import { MOMENTS } from './moments'

export const RANDOM_HASH = '#random'

/** The hash of a random moment, and the moment. */
export function randomMoment(random = Math.random) {
  const moment = MOMENTS[Math.floor(random() * MOMENTS.length)]
  const { view, place, activeLayers } = destinationTarget(moment)
  return {
    moment,
    hash: writeUrlState({
      view: view!,
      place: place!,
      year: moment.when,
      activeLayers: activeLayers!,
    }),
  }
}

/** Follows the page's address if it is the random link. */
export function followRandomLink(): void {
  if (window.location.hash !== RANDOM_HASH) return
  const { moment, hash } = randomMoment()
  history.replaceState(null, '', hash)
  useBanner.getState().show(moment)
}
