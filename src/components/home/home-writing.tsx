import Image from 'next/image'
import type { ReactNode } from 'react'
import { getFormatter, getTranslations } from 'next-intl/server'

import { HomeSection } from '@/components/home/home-sidebar-layout'
import { PubChevron } from '@/components/pub-chevron'
import { RisoTile, WRITING_FIGURES, WRITING_INKS, type WritingInk } from '@/components/riso-tile'
import { Link } from '@/i18n/navigation'
import { toArticleCard, type ArticleCard } from '@/lib/article-cards'
import { localDigits, numberingSystemOf } from '@/lib/digits'
import { focalPointStyle } from '@/lib/media-image'
import type { Article } from '@/payload-types'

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
    ink: card.image ? undefined : WRITING_INKS[tiles++ % WRITING_INKS.length],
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
      <div className="pub-bleed">
        <div className="overflow-hidden">
          <ul className="pub-writing-featured" role="list">
            {featured.map(({ card, date, ink }) => (
              <FeaturedCard card={card} date={date} ink={ink} key={card.id} readLabel={readLabel} />
            ))}
          </ul>
        </div>
        {more.length ? (
          <ul className="pub-reveal-rows border-t border-pub-rule" role="list">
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
export function FeaturedCard({
  card,
  chip,
  date,
  ink,
  readLabel,
}: {
  card: ArticleCard
  /** Beside the title: the article index's language chip. */
  chip?: ReactNode
  date: string
  ink?: WritingInk
  readLabel: string
}) {
  return (
    <li className="flex min-w-0 flex-col border-e border-b border-pub-rule">
      <Link
        className="group flex flex-1 flex-col focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pub-ink"
        data-post=""
        href={card.href}
      >
        <div aria-hidden className="pub-writing-featured-media">
          {ink ? (
            <RisoTile
              figure={WRITING_FIGURES[ink]}
              foot={card.dateLabel}
              ink={ink}
              label={card.category}
            />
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
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="pub-writing-featured-title pub-article-title font-sans font-medium text-pretty text-pub-ink group-hover:underline">
              <bdi>{card.title}</bdi>
            </h3>
            {chip}
          </div>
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
    <li className="pub-reveal-row pub-writing-row-item" data-cover={card.image ? '' : undefined}>
      {card.image ? (
        <span aria-hidden className="pub-reveal-cover">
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
        <span className="pub-reveal-meta font-mono text-(length:--pub-text-xs) leading-5 tabular-nums lg:text-(length:--pub-text-sm)/6">
          {date}
          {card.readTimeLabel ? (
            <span className="lg:hidden">
              {' · '}
              {card.readTimeLabel}
            </span>
          ) : null}
        </span>
        <div className="pub-reveal-main">
          <Link
            className="pub-reveal-link text-(length:--pub-text-md) leading-6 font-medium"
            href={card.href}
          >
            <bdi>{card.title}</bdi>
          </Link>
          {card.excerpt ? (
            <p className="pub-reveal-excerpt">
              <bdi>{card.excerpt}</bdi>
            </p>
          ) : null}
          <span aria-hidden className="pub-reveal-cta">
            <span>{readLabel}</span>
            <PubChevron />
          </span>
        </div>
        <span className="pub-reveal-meta max-w-full truncate text-(length:--pub-text-xs) leading-5 lg:text-(length:--pub-text-sm)/6">
          <bdi>{byline}</bdi>
        </span>
        <span className="pub-reveal-meta min-w-0 truncate text-end text-(length:--pub-text-sm)/6 whitespace-nowrap tabular-nums max-lg:hidden">
          {card.readTimeLabel}
        </span>
      </div>
      <PubChevron className="pub-reveal-chevron lg:mt-1" />
    </li>
  )
}
