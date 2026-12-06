import Image from 'next/image'
import { getFormatter, getTranslations } from 'next-intl/server'

import { CardNoise } from '@/components/home/offerings-art/primitives'
import { HomeSection } from '@/components/home/home-sidebar-layout'
import { PubChevron } from '@/components/pub-chevron'
import { Link } from '@/i18n/navigation'
import { toArticleCard, type ArticleCard } from '@/lib/article-cards'
import { focalPointStyle } from '@/lib/media-image'
import type { Article } from '@/payload-types'

/** The risograph inks a tile without a cover prints in, in turn; Cobalt leads. */
const INKS = ['cobalt', 'vermilion', 'olive'] as const
type Ink = (typeof INKS)[number]

/**
 * laravel.com's "writing" row: three cards, the middle one dropped 64px,
 * each a different shape from 1024px; below, a row that scrolls sideways
 * and snaps (`.pub-writing-list` in public-theme.css). The page leaves the
 * section out when there is nothing to show.
 */
export async function HomeWriting({ articles, locale }: { articles: Article[]; locale: string }) {
  if (!articles.length) return null
  const [t, tArticle, tArticles, format] = await Promise.all([
    getTranslations('Home.sections.writing'),
    getTranslations('Article'),
    getTranslations('Articles'),
    getFormatter(),
  ])
  // Each card without a cover takes the next ink, so two tiles side by side never share one.
  let tiles = 0
  const cards = articles.map((a) => {
    const card = toArticleCard(a, {
      locale,
      format,
      minutesLabel: (m) => tArticle('minutes', { count: m }),
      and: tArticle('and'),
      otherCategory: tArticles('notes'),
    })
    return { card, ink: card.image ? undefined : INKS[tiles++ % INKS.length] }
  })
  return (
    <HomeSection
      action={{ label: t('all'), href: '/articles' }}
      id="writing"
      lead={t('lead')}
      rest={t('rest')}
    >
      <ul className="pub-writing-list" role="list">
        {cards.map(({ card, ink }) => (
          <li key={card.id}>
            <Link
              className="group flex flex-col gap-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pub-ink"
              href={card.href}
            >
              <span className="pub-writing-media relative block overflow-hidden border border-pub-rule bg-pub-surface-subtle">
                {ink ? (
                  <Tile card={card} ink={ink} />
                ) : card.image ? (
                  <Image
                    alt={card.image.alt}
                    className="object-cover"
                    fill
                    sizes="(min-width: 64rem) 320px, (min-width: 40rem) 30vw, 288px"
                    src={card.image.src}
                    style={focalPointStyle(card.image)}
                  />
                ) : null}
              </span>
              <span className="flex flex-col gap-1">
                <span className="text-base/[1.4] font-medium text-pretty text-pub-ink">
                  <span className="pub-writing-title">
                    <bdi>{card.title}</bdi>
                  </span>
                  <PubChevron className="pub-writing-chevron" />
                </span>
                <span className="text-sm/5 text-pub-secondary">
                  <bdi>{card.author.name || card.category}</bdi>
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </HomeSection>
  )
}

/**
 * A card without a cover: a flat risograph ink with the offering cards'
 * film grain, a hairline inset frame, a faint column grid and a line figure
 * of its ink (a stack of folios, a stepped arch, an open book), the
 * publication at the top and the year at the foot.
 */
function Tile({ card, ink }: { card: ArticleCard; ink: Ink }) {
  return (
    <span className="pub-writing-tile" data-ink={ink}>
      <svg
        aria-hidden
        className="pub-writing-art"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
        stroke="#fff"
        viewBox="0 0 400 300"
      >
        <path d={GRID} strokeOpacity="0.1" vectorEffect="non-scaling-stroke" />
        <path d={FIGURES[ink]} strokeOpacity="0.48" vectorEffect="non-scaling-stroke" />
      </svg>
      <CardNoise />
      <span className="pub-writing-tile-label">
        <span aria-hidden className="pub-writing-tile-glyph" />
        <span className="min-w-0 truncate">{card.category}</span>
      </span>
      <span className="pub-writing-tile-year">{card.dateLabel}</span>
    </span>
  )
}

/** Five columns and a baseline at two thirds. */
const GRID = 'M80 0V300M160 0V300M240 0V300M320 0V300M0 200H400'

const FIGURES: Record<Ink, string> = {
  // Five folios stacked, seen from above at an angle, the top one folded.
  cobalt: [
    'M250 92L330 132L250 172L170 132Z',
    'M210 112L290 152',
    ...[8, 16, 24, 32].map((y) => `M170 ${132 + y}L250 ${172 + y}L330 ${132 + y}`),
    'M170 132V164M250 172V204M330 132V164',
  ].join(''),
  // A library arch in three steps, shelves inside the smallest.
  vermilion: [
    ...[84, 64, 44].map(
      (r) => `M${250 - r} 236V${200 - r * 0.6}A${r} ${r} 0 0 1 ${250 + r} ${200 - r * 0.6}V236`,
    ),
    'M156 236H344M148 246H352M140 256H360',
    'M206 184H294M206 208H294',
  ].join(''),
  // An open book from the front, lines of text on each page.
  olive: [
    'M250 104V232',
    'M250 104Q206 90 162 104V232Q206 218 250 232',
    'M250 104Q294 90 338 104V232Q294 218 250 232',
    ...[128, 148, 168, 188].map(
      (y) => `M176 ${y}Q206 ${y - 8} 236 ${y}M264 ${y}Q294 ${y - 8} 324 ${y}`,
    ),
  ].join(''),
}
