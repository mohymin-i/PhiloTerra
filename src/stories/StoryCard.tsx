import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { CloseIcon, NextIcon, PauseIcon, PlayIcon } from '../components/icons'
import { ExternalLink, QueryStatus } from '../components/ui'
import { loadBorders, periodFor } from '../data/borders'
import { useBorders } from '../layers/borders/useBorders'
import { PHONE, useMediaQuery } from '../lib/useMediaQuery'
import { useQuery } from '../lib/useQuery'
import { articleUrl, commonsFile } from '../lib/wiki'
import { stepMs } from './pace'
import { PLACE_COLORS } from './placeColors'
import { useStoryStore } from './store'
import { dotOf, type Story, type StoryPicture } from './types'

/** How far a finger moves sideways, px, for a swipe to turn the step. */
const SWIPE_PX = 60

/** A story's text and controls: a side panel on big screens, a sheet along the bottom on phones. */
export function StoryCard({ story, step }: { story: Story; step: number }) {
  const { goToStep, setPlaying, close, explore } = useStoryStore.getState()
  const playing = useStoryStore((s) => s.playing)
  const phone = useMediaQuery(PHONE)
  const now = story.steps[step]
  const last = step === story.steps.length - 1
  const card = useRef<HTMLElement>(null)
  const text = useRef<HTMLDivElement>(null)

  usePlay(story, step, phone)
  usePreload(story, step + 1)
  useKeys()
  const swipe = useSwipe()

  // The story takes the focus, so the keys and a screen reader start from it.
  useEffect(() => card.current?.focus(), [])
  useEffect(() => {
    text.current?.scrollTo?.({ top: 0 })
  }, [step])

  return (
    <section
      className="story-card panel"
      ref={card}
      tabIndex={-1}
      aria-label={`Story: ${story.title}`}
      {...swipe}
    >
      <header>
        <p className="muted small">
          {story.title} · {step + 1} of {story.steps.length}
        </p>
        <button className="icon-button" onClick={close} aria-label="Close the story">
          <CloseIcon />
        </button>
      </header>
      <div className="story-text" ref={text}>
        {/* A new step is read out; its key makes it fade in. */}
        <div aria-live="polite" key={step} className="story-step">
          <p className="story-date">{now.date}</p>
          <h2>{now.title}</h2>
          <Picture picture={now.picture} />
          {phone ? <p>{now.short}</p> : now.long.map((p) => <p key={p}>{p}</p>)}
          {now.uncertain && (
            <p className="story-uncertain small">
              <strong>Not certain:</strong> {now.uncertain}
            </p>
          )}
          <p className="small">
            Read more:{' '}
            {now.reading.map((title, i) => (
              <span key={title}>
                {i > 0 && ', '}
                <ExternalLink href={articleUrl(title)}>{title}</ExternalLink>
              </span>
            ))}
          </p>
          <Key story={story} step={step} />
        </div>
        {last && (
          <div className="story-end">
            <button className="primary" onClick={explore}>
              {story.explore.label}
            </button>
            <button onClick={() => goToStep(0)}>Start again</button>
            <button onClick={close}>Close</button>
          </div>
        )}
      </div>
      <footer>
        <input
          type="range"
          min={0}
          max={story.steps.length - 1}
          step={1}
          value={step}
          onChange={(e) => goToStep(Number(e.target.value))}
          aria-label="Step of the story"
          aria-valuetext={`${step + 1} of ${story.steps.length}: ${now.title}, ${now.date}`}
          style={{ '--p': step / (story.steps.length - 1) } as CSSProperties}
        />
        <div className="story-controls">
          <button onClick={() => goToStep(step - 1)} disabled={step === 0}>
            <NextIcon back /> Back
          </button>
          <button
            onClick={() => setPlaying(!playing)}
            disabled={last}
            aria-label={playing ? 'Pause' : 'Play the story'}
          >
            {playing ? <PauseIcon /> : <PlayIcon />}
            <span aria-hidden="true">{playing ? 'Pause' : 'Play'}</span>
          </button>
          <button className="story-next" onClick={() => goToStep(step + 1)} disabled={last}>
            Next <NextIcon />
          </button>
        </div>
      </footer>
    </section>
  )
}

/** Commons gives some artists a paragraph, which the picture's page, a tap away, shows whole. */
const shortCredit = (artist: string) =>
  artist.length > 90 ? `${artist.slice(0, 80).replace(/\W+\w*$/, '')}…` : artist

function Picture({ picture }: { picture: StoryPicture }) {
  const query = useQuery(`commons:${picture.file}`, () => commonsFile(picture.file))
  return (
    <figure>
      <QueryStatus query={query} empty="" skeleton={4}>
        {(photo) => (
          <ExternalLink href={photo.pageUrl}>
            <img src={photo.thumbUrl} alt={picture.alt} width={photo.width} height={photo.height} />
          </ExternalLink>
        )}
      </QueryStatus>
      <figcaption className="muted small">
        {picture.caption}
        {query.data && (
          <span className="story-credit">
            {' '}
            {[
              query.data.artist && shortCredit(query.data.artist),
              query.data.license,
              'Wikimedia Commons',
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        )}
      </figcaption>
    </figure>
  )
}

/** What the dots, lines and stripes on the step's map mean. */
function Key({ story, step }: { story: Story; step: number }) {
  const { places, march, routes, states, countries, wins = true } = story.steps[step]
  const shown = places.map((id) => story.places[id])
  const dots = new Map(shown.map((p) => [story.key[p.kind], PLACE_COLORS[dotOf(p.kind)]]))
  const marked = states ?? countries
  const stripes = marked
    ? `Gold stripes mark ${marked.label}.`
    : story.follows && wins && step > 0 && 'Gold stripes mark land conquered in this step.'
  return (
    <p className="story-key muted small">
      {[...dots].map(([label, color]) => (
        <span key={label}>
          <span className="story-dot" style={{ background: color }} aria-hidden="true" /> {label}
        </span>
      ))}
      <span>Tap a place for a note.</span>
      {stripes && <span>{stripes}</span>}
      {step > 0 && story.lingers && <span>{story.lingers}</span>}
      {shown.some((p) => p.people) && <span>{story.peopleNote}</span>}
      {(march || routes) && <span>{story.routeNote}</span>}
    </p>
  )
}

/** Play: on to the next step once this one's map is there and its text has had time to be read. */
function usePlay(story: Story, step: number, phone: boolean) {
  const playing = useStoryStore((s) => s.playing)
  const reading = useStoryStore((s) => s.reading)
  const now = story.steps[step]
  const loading = useBorders(now.when).loading
  const visible = usePageVisible()
  const running = playing && !reading && !loading && visible
  useEffect(() => {
    if (!running) return
    const t = setTimeout(() => useStoryStore.getState().goToStep(step + 1), stepMs(now, phone))
    return () => clearTimeout(t)
  }, [running, now, step, phone])
}

function usePageVisible(): boolean {
  const [visible, setVisible] = useState(!document.hidden)
  useEffect(() => {
    const update = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])
  return visible
}

/** Fetches a coming step's borders and picture. A failure shows, with Try again, once the step does. */
function usePreload(story: Story, step: number) {
  useEffect(() => {
    const next = story.steps[step]
    if (!next) return
    const warn = (error: unknown) => console.warn('PhiloTerra: story preload', error)
    const period = periodFor(next.when)
    if (period !== null) loadBorders(period).catch(warn)
    commonsFile(next.picture.file).then((photo) => {
      new Image().src = photo.thumbUrl
    }, warn)
  }, [story, step])
}

/** Arrow keys turn the step, Space plays or pauses, Escape closes. */
function useKeys() {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
      const on = e.target instanceof Element ? e.target.closest('button, a, input') : null
      const { step, playing, story, goToStep, setPlaying, close } = useStoryStore.getState()
      if (e.key === 'Escape') close()
      // The slider has its own arrow keys, and Space presses a button.
      else if (on?.tagName === 'INPUT' || (e.key === ' ' && on)) return
      else if (e.key === 'ArrowRight') goToStep(step + 1)
      else if (e.key === 'ArrowLeft') goToStep(step - 1)
      else if (e.key === ' ') setPlaying(!playing && step < story!.steps.length - 1)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}

/** A sideways swipe over the card turns the step; the slider keeps its own drags. */
function useSwipe() {
  const from = useRef<{ x: number; y: number } | null>(null)
  return {
    onTouchStart: (e: React.TouchEvent) => {
      const inSlider = e.target instanceof HTMLInputElement
      const t = e.touches[0]
      from.current = inSlider || e.touches.length > 1 ? null : { x: t.clientX, y: t.clientY }
    },
    onTouchEnd: (e: React.TouchEvent) => {
      if (!from.current) return
      const t = e.changedTouches[0]
      const [dx, dy] = [t.clientX - from.current.x, t.clientY - from.current.y]
      from.current = null
      if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < 2 * Math.abs(dy)) return
      const { step, goToStep } = useStoryStore.getState()
      goToStep(step + (dx < 0 ? 1 : -1))
    },
  }
}
