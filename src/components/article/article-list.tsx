import Image from 'next/image'

import { PubChevron } from '@/components/pub-chevron'
import { RisoTile, WRITING_FIGURES, WRITING_INKS } from '@/components/riso-tile'
import Link from 'next/link'
import type { ArticleCard } from '@/lib/article-cards'
import { focalPointStyle } from '@/lib/media-image'

/** What the index's rows and cards print beside the article itself. */
export type ArticleListLabels = {
  read: string
  /** The language chip's word for each script. */
  language: Record<'ar' | 'en', string>
}

/**
 * The chip an article gets when its title is in the other language than the
 * page's, so an Arabic essay on `/en` reads as one, not as a bug.
 */
export function LanguageChip({
  card,
  labels,
  locale,
}: {
  card: ArticleCard
  labels: ArticleListLabels
  locale: string
}) {
  if (!card.language || card.language === locale) return null
  return (
    <span className="pub-study-chip" lang={card.language}>
      {labels.language[card.language]}
    </span>
  )
}

/**
 * One page of the article index as `/study`'s rows: from 1024px six columns
 * (date, title, publication, author, reading time, chevron) on fixed rails.
 * Phones read the publication and reading time beside the date. Under a fine
 * pointer from 768px, a row opens to its cover, excerpt and link.
 */
export function ArticleRows({
  cards,
  labels,
  locale,
}: {
  cards: ArticleCard[]
  labels: ArticleListLabels
  locale: string
}) {
  if (!cards.length) return null
  return (
    <ul className="pub-reveal-rows" role="list">
      {cards.map((card) => (
        <li
          className="pub-reveal-row pub-article-row-item"
          data-cover={card.image ? '' : undefined}
          key={card.id}
        >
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
              <time dateTime={card.date}>{card.dateLabel}</time>
              <span className="lg:hidden">
                {[card.category, card.readTimeLabel].filter(Boolean).map((part) => (
                  <bdi key={part}>{` · ${part}`}</bdi>
                ))}
              </span>
            </span>
            <div className="pub-reveal-main">
              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                <Link className="pub-reveal-link min-w-0" data-post="" href={card.href}>
                  <h3 className="pub-article-title font-sans text-(length:--pub-text-md) leading-6 font-medium">
                    <bdi>{card.title}</bdi>
                  </h3>
                </Link>
                <LanguageChip card={card} labels={labels} locale={locale} />
              </div>
              {card.excerpt ? (
                <p className="pub-reveal-excerpt">
                  <bdi>{card.excerpt}</bdi>
                </p>
              ) : null}
              <span aria-hidden className="pub-reveal-cta">
                <span>{labels.read}</span>
                <PubChevron />
              </span>
            </div>
            <span className="pub-reveal-meta min-w-0 truncate text-(length:--pub-text-sm)/6 max-lg:hidden">
              <bdi>{card.category}</bdi>
            </span>
            <span className="pub-reveal-meta min-w-0 truncate text-(length:--pub-text-sm)/6 max-lg:hidden">
              <bdi>{card.author.name}</bdi>
            </span>
            <span className="pub-reveal-meta min-w-0 truncate text-end font-mono text-(length:--pub-text-sm)/6 whitespace-nowrap tabular-nums max-lg:hidden">
              {card.readTimeLabel}
            </span>
          </div>
          <PubChevron className="pub-reveal-chevron lg:mt-1" />
        </li>
      ))}
    </ul>
  )
}

/**
 * A cover keeps its own shape at the card's width, from 4:5 to 2.2:1, as on
 * `/study`; the box's max height crops anything taller. Without a size, 4:3.
 */
const coverRatio = (image: NonNullable<ArticleCard['image']>) =>
  image.width && image.height ? Math.min(Math.max(image.width / image.height, 0.8), 2.2) : 4 / 3

/**
 * One page of the article index as `/study`'s grid: one column on phones, two
 * from 768px, four from 1280px, in boxes of one height. An article without a
 * cover prints a risograph tile, each in the next ink so neighbours differ.
 */
export function ArticleCards({
  cards,
  labels,
  locale,
}: {
  cards: ArticleCard[]
  labels: ArticleListLabels
  locale: string
}) {
  let tiles = 0
  return (
    <div className="overflow-hidden">
      <ul className="pub-study-grid" role="list">
        {cards.map((card) => {
          const ink = card.image ? undefined : WRITING_INKS[tiles++ % WRITING_INKS.length]
          const byline = [card.author.name, card.readTimeLabel].filter(Boolean)
          return (
            <li className="pub-study-card" key={card.id}>
              <Link
                className="group flex h-full flex-col focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pub-ink"
                data-post=""
                href={card.href}
              >
                <div
                  aria-hidden
                  className={`pub-study-card-media ${card.image ? '' : 'pub-study-card-media-default'}`}
                  style={card.image ? { aspectRatio: String(coverRatio(card.image)) } : undefined}
                >
                  {card.image ? (
                    <Image
                      alt=""
                      className="object-cover"
                      fill
                      sizes="(min-width: 80rem) 320px, (min-width: 48rem) 50vw, 100vw"
                      src={card.image.src}
                      style={focalPointStyle(card.image)}
                    />
                  ) : ink ? (
                    <RisoTile
                      figure={WRITING_FIGURES[ink]}
                      foot={card.dateLabel}
                      ink={ink}
                      label={card.category}
                    />
                  ) : null}
                </div>
                <div className="pub-study-card-body">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-(length:--pub-text-xs)/5 text-pub-muted tabular-nums">
                    <span className="min-w-0 truncate">
                      <bdi>{card.category}</bdi> ·{' '}
                      <time dateTime={card.date}>{card.dateLabel}</time>
                    </span>
                    <LanguageChip card={card} labels={labels} locale={locale} />
                  </p>
                  <h3 className="pub-study-card-title pub-article-title line-clamp-2 font-sans font-medium text-pretty text-pub-ink group-hover:underline">
                    <bdi>{card.title}</bdi>
                  </h3>
                  {card.excerpt ? (
                    <p className="pub-study-card-excerpt line-clamp-2 text-pretty text-pub-secondary">
                      <bdi>{card.excerpt}</bdi>
                    </p>
                  ) : null}
                  {byline.length ? (
                    <p className="text-(length:--pub-text-sm)/5 text-pub-muted tabular-nums">
                      {byline.map((part, i) => (
                        <bdi key={part}>{`${i ? ' · ' : ''}${part}`}</bdi>
                      ))}
                    </p>
                  ) : null}
                </div>
                <div className="pub-study-card-footer">
                  <span className="inline-flex items-center gap-1 text-(length:--pub-text-sm)/5 font-medium text-pub-ink">
                    <span className="hover-underline">{labels.read}</span>
                    <PubChevron className="text-pub-secondary group-hover:translate-x-px rtl:group-hover:-translate-x-px" />
                  </span>
                </div>
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
