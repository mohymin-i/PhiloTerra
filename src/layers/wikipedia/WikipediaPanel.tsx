import { Fragment } from 'react'
import { ExternalLink, QueryStatus } from '../../components/ui'
import { SaveArticleButton } from '../../components/SaveArticleButton'
import { wikipediaArticleId } from '../../account/records'
import { formatDistance } from '../../lib/units'
import { useAppStore } from '../../state/store'
import { chooseNearby, SHORT_ARTICLE_WORDS } from '../../lib/wiki'
import type { Article, NatureTopic, RegionArticle } from '../../lib/wiki'
import type { Place } from '../../state/store'
import type { PanelProps } from '../types'
import { useNatureLinks } from './useNatureLinks'
import { useNearbyArticles } from './useNearbyArticles'
import { useRegionArticle } from './useRegionArticle'

const TOPICS: { topic: NatureTopic; label: string }[] = [
  { topic: 'geology', label: 'Geology' },
  { topic: 'flora', label: 'Flora' },
  { topic: 'fauna', label: 'Fauna' },
]

export function WikipediaPanel({ place }: PanelProps) {
  const region = useRegionArticle(place)
  return (
    <>
      <RegionArticle query={region} />
      <h4>Nearby</h4>
      <NearbyArticles place={place} skip={region.data?.pageId} />
      <h4>Land and wildlife</h4>
      <NatureLinks place={place} />
    </>
  )
}

/** The state's or province's article (or the country's), first. Nothing at sea. */
function RegionArticle({ query }: { query: ReturnType<typeof useRegionArticle> }) {
  if (query.data === null) return null
  return (
    <>
      <h4>{query.data?.level === 'country' ? 'Country' : 'State or province'}</h4>
      <QueryStatus query={query} empty={null}>
        {(a) =>
          a && (
            <ul className="item-list">
              <ArticleItem article={a} />
            </ul>
          )
        }
      </QueryStatus>
    </>
  )
}

/**
 * The two nearest articles worth reading; the rest, and the stubs (under
 * ~200 words), each behind a disclosure.
 */
function NearbyArticles({ place, skip }: { place: Place; skip?: number }) {
  const query = useNearbyArticles(place)
  const units = useAppStore((s) => s.units)
  const within = formatDistance(10, units)
  return (
    <QueryStatus
      query={query}
      isEmpty={(a) => a.filter((x) => x.pageId !== skip).length === 0}
      empty={`No Wikipedia articles within ${within}.`}
    >
      {(articles) => {
        const { recommended, more, short } = chooseNearby(articles, skip)
        return (
          <>
            {recommended.length > 0 ? (
              <ArticleList articles={recommended} />
            ) : (
              <p className="muted small">
                Only short articles within {within}, of under {SHORT_ARTICLE_WORDS} words.
              </p>
            )}
            {more.length > 0 && (
              <details className="small">
                <summary>More nearby ({more.length})</summary>
                <ArticleList articles={more} />
              </details>
            )}
            {short.length > 0 && (
              <details className="small">
                <summary>
                  Short articles ({short.length}), under {SHORT_ARTICLE_WORDS} words
                </summary>
                <ArticleList articles={short} />
              </details>
            )}
          </>
        )
      }}
    </QueryStatus>
  )
}

function ArticleList({ articles }: { articles: Article[] }) {
  return (
    <ul className="item-list">
      {articles.map((a) => (
        <ArticleItem key={a.pageId} article={a} />
      ))}
    </ul>
  )
}

function ArticleItem({ article: a }: { article: Article | RegionArticle }) {
  const units = useAppStore((s) => s.units)
  const distance =
    'distanceKm' in a &&
    // Coordinates closer than this are the same spot (a search lands on its article).
    (a.distanceKm < 0.05 ? 'Here' : `${formatDistance(a.distanceKm, units)} away`)
  return (
    <li className="item">
      {a.thumbnail ? (
        <img src={a.thumbnail} alt="" loading="lazy" className="item-thumb" />
      ) : (
        <div className="item-thumb" />
      )}
      <div className="item-text">
        <ExternalLink href={a.url}>{a.title}</ExternalLink>
        <p className="muted small">{[a.description, distance].filter(Boolean).join(' · ')}</p>
      </div>
      <SaveArticleButton
        article={{
          id: wikipediaArticleId(a.pageId),
          title: a.title,
          url: a.url,
          description: a.description ?? null,
          thumbnail: a.thumbnail ?? null,
        }}
      />
    </li>
  )
}

/** Geology, flora and fauna articles for the city, region and country, most specific first. */
function NatureLinks({ place }: { place: Place }) {
  const query = useNatureLinks(place)
  return (
    <QueryStatus
      query={query}
      isEmpty={(links) => links.length === 0}
      empty="No Wikipedia articles on this area's geology, flora or fauna."
    >
      {(links) => (
        <dl className="facts">
          {TOPICS.map(({ topic, label }) => {
            const own = links.filter((l) => l.topic === topic)
            if (own.length === 0) return null
            return (
              <Fragment key={topic}>
                <dt>{label}</dt>
                <dd>
                  {own.map((l, i) => (
                    <Fragment key={l.url}>
                      {i > 0 && ' · '}
                      <ExternalLink href={l.url}>{l.label}</ExternalLink>
                    </Fragment>
                  ))}
                </dd>
              </Fragment>
            )
          })}
        </dl>
      )}
    </QueryStatus>
  )
}
