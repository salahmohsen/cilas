import Image from 'next/image'
import { getFormatter, getTranslations } from 'next-intl/server'

import { CardNoise } from '@/components/home/offerings-art/primitives'
import { HomeSection } from '@/components/home/home-sidebar-layout'
import { PubChevron } from '@/components/pub-chevron'
import { Link } from '@/i18n/navigation'
import { toArticleCard, type ArticleCard } from '@/lib/article-cards'
import { localDigits, numberingSystemOf } from '@/lib/digits'
import { focalPointStyle } from '@/lib/media-image'
import type { Article } from '@/payload-types'

/** The risograph inks a tile without a cover prints in, in turn; Cobalt leads. */
const INKS = ['cobalt', 'vermilion', 'olive'] as const
type Ink = (typeof INKS)[number]

/**
 * The home writing section: the first three featured articles in laravel.com/blog's
 * 3-up hairline-collapsed strip, followed by any remaining articles as dated
 * editorial rows with the `/study` cover-reveal hover animation. Left out when
 * there is nothing to show.
 */
export async function HomeWriting({ articles, locale }: { articles: Article[]; locale: string }) {
  if (!articles.length) return null
  const [t, tArticle, tArticles, format] = await Promise.all([
    getTranslations('Home.sections.writing'),
    getTranslations('Article'),
    getTranslations('Articles'),
    getFormatter(),
  ])
  const cards = articles.map((a) =>
    toArticleCard(a, {
      locale,
      format,
      minutesLabel: (m) => tArticle('minutes', { count: m }),
      and: tArticle('and'),
      otherCategory: tArticles('notes'),
    }),
  )
  const formatShortDate = (isoDate: string) => {
    if (!isoDate) return ''
    const parsed = new Date(`${isoDate}T12:00:00Z`)
    if (Number.isNaN(parsed.getTime())) return ''
    return format.dateTime(parsed, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      numberingSystem: numberingSystemOf(locale),
    })
  }
  // Each featured card without a cover takes the next ink, so neighbours never share one.
  let tiles = 0
  const featured = cards.slice(0, 3).map((card) => ({
    card,
    date: formatShortDate(card.date),
    ink: card.image ? undefined : INKS[tiles++ % INKS.length],
  }))
  const more = cards.slice(3)
  const readLabel = t('read')
  return (
    <HomeSection
      action={{ label: t('all'), href: '/articles' }}
      id="writing"
      lead={t('lead')}
      rest={t('rest')}
    >
      <div className="pub-writing-bleed">
        <div className="overflow-hidden">
          <ul className="pub-writing-featured" role="list">
            {featured.map(({ card, date, ink }) => (
              <FeaturedCard card={card} date={date} ink={ink} key={card.id} readLabel={readLabel} />
            ))}
          </ul>
        </div>
        {more.length ? (
          <ul className="pub-writing-rows" role="list">
            {more.map((card) => (
              <ArticleRow card={card} key={card.id} locale={locale} readLabel={readLabel} />
            ))}
          </ul>
        ) : null}
      </div>
    </HomeSection>
  )
}

/**
 * One card of the 3-up hairline-collapsed featured strip: 16:9 cover (or
 * risograph tile), title, 2-line excerpt, author and date, and footer CTA.
 */
function FeaturedCard({
  card,
  date,
  ink,
  readLabel,
}: {
  card: ArticleCard
  date: string
  ink?: Ink
  readLabel: string
}) {
  return (
    <li className="flex min-w-0 flex-col border-e border-b border-pub-rule">
      <Link
        className="group flex flex-1 flex-col focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pub-ink"
        href={card.href}
      >
        <div aria-hidden className="pub-writing-featured-media">
          {ink ? (
            <Tile card={card} ink={ink} />
          ) : card.image ? (
            <Image
              alt={card.image.alt}
              className="object-cover"
              fill
              sizes="(min-width: 64rem) 360px, 100vw"
              src={card.image.src}
              style={focalPointStyle(card.image)}
            />
          ) : null}
        </div>
        <div className="pub-writing-featured-body">
          <h3 className="pub-writing-featured-title font-sans font-medium text-pretty text-pub-ink group-hover:underline">
            <bdi>{card.title}</bdi>
          </h3>
          {card.excerpt ? (
            <p className="pub-writing-featured-excerpt line-clamp-2 font-medium text-pretty text-pub-secondary">
              <bdi>{card.excerpt}</bdi>
            </p>
          ) : null}
          {card.author.name || date ? (
            <p className="pt-2 text-(length:--pub-text-sm)/5 text-pub-muted tabular-nums">
              {card.author.name ? (
                <>
                  <bdi>{card.author.name}</bdi>
                  {date ? ' · ' : null}
                </>
              ) : null}
              {date}
            </p>
          ) : null}
        </div>
        <div className="pub-writing-featured-footer">
          <span className="inline-flex items-center gap-1 text-(length:--pub-text-sm)/5 font-medium text-pub-ink">
            <span className="hover-underline">{readLabel}</span>
            <PubChevron className="text-pub-secondary group-hover:translate-x-px rtl:group-hover:-translate-x-px" />
          </span>
        </div>
      </Link>
    </li>
  )
}

/**
 * An article past the third as an editorial row: from 1024px five columns
 * aligned with `#events` (date, title, author/category, reading time, chevron).
 * Under a fine pointer from 768px, hovering or focusing opens the row to its
 * cover photo, excerpt and CTA while siblings step back.
 */
function ArticleRow({
  card,
  locale,
  readLabel,
}: {
  card: ArticleCard
  locale: string
  readLabel: string
}) {
  const date = localDigits(card.date.replaceAll('-', '.'), locale)
  const byline = card.author.name || card.category
  return (
    <li className="pub-writing-row-item" data-cover={card.image ? '' : undefined}>
      {card.image ? (
        <span aria-hidden className="pub-writing-row-cover">
          <Image
            alt=""
            className="object-cover"
            decoding="async"
            fill
            loading="lazy"
            sizes="(min-width: 80rem) 1065px, 100vw"
            src={card.image.src}
            style={focalPointStyle(card.image)}
          />
        </span>
      ) : null}
      <div className="flex min-w-0 flex-col items-start gap-1 lg:contents">
        <span className="pub-writing-row-meta font-mono text-(length:--pub-text-xs) leading-5 tabular-nums lg:text-(length:--pub-text-sm)/6">
          {date}
          {card.readTimeLabel ? (
            <span className="lg:hidden">
              {' · '}
              {card.readTimeLabel}
            </span>
          ) : null}
        </span>
        <div className="pub-writing-row-main">
          <Link
            className="pub-writing-row-link text-(length:--pub-text-md) leading-6 font-medium"
            href={card.href}
          >
            <bdi>{card.title}</bdi>
          </Link>
          {card.excerpt ? (
            <p className="pub-writing-row-excerpt">
              <bdi>{card.excerpt}</bdi>
            </p>
          ) : null}
          <span aria-hidden className="pub-writing-row-cta">
            <span>{readLabel}</span>
            <PubChevron />
          </span>
        </div>
        <span className="pub-writing-row-meta max-w-full truncate text-(length:--pub-text-xs) leading-5 lg:text-(length:--pub-text-sm)/6">
          <bdi>{byline}</bdi>
        </span>
        <span className="pub-writing-row-meta text-end text-(length:--pub-text-sm)/6 whitespace-nowrap tabular-nums max-lg:hidden">
          {card.readTimeLabel}
        </span>
      </div>
      <PubChevron className="pub-writing-row-chevron lg:mt-1" />
    </li>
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
