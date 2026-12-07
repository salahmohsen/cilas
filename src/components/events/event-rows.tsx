import Image from 'next/image'
import Link from 'next/link'

import { PubChevron } from '@/components/pub-chevron'
import { byYear, type EventCard } from '@/lib/event-cards'
import { localDigits } from '@/lib/digits'
import { focalPointStyle } from '@/lib/media-image'

/**
 * The past events as laravel.com/cloud/events' list: a year heading, then a
 * row an event, newest first, with `/study`'s cover reveal. From 1024px five
 * columns on fixed rails (date, title, kind, speakers or venue, chevron);
 * phones read the kind and the place beside the date.
 */
export function EventRows({
  cards,
  action,
  locale,
}: {
  cards: EventCard[]
  action: string
  locale: string
}) {
  return (
    <div className="pub-event-years">
      {byYear(cards).map(({ year, cards }) => (
        <section aria-labelledby={`events-${year}`} key={year}>
          <h3 className="pub-event-year" id={`events-${year}`}>
            {localDigits(year, locale)}
          </h3>
          <ul className="pub-reveal-rows" role="list">
            {cards.map((card) => (
              <li
                className="pub-reveal-row pub-event-archive-row"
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
                    <time dateTime={card.day}>{card.monthDay ?? card.dateLabel}</time>
                    <span className="lg:hidden">
                      {[card.typeLabel, card.place].filter(Boolean).map((part) => (
                        <span key={part}>
                          {' · '}
                          <bdi>{part}</bdi>
                        </span>
                      ))}
                    </span>
                  </span>
                  <div className="pub-reveal-main">
                    <Link className="pub-reveal-link min-w-0" href={card.href}>
                      <h4 className="pub-article-title m-0 font-sans text-(length:--pub-text-md) leading-6 font-medium">
                        <bdi>{card.title}</bdi>
                      </h4>
                    </Link>
                    {card.excerpt ? (
                      <p className="pub-reveal-excerpt rtl:text-right" dir="auto">
                        {card.excerpt}
                      </p>
                    ) : null}
                    <span aria-hidden className="pub-reveal-cta">
                      <span>{action}</span>
                      <PubChevron />
                    </span>
                  </div>
                  <span className="pub-reveal-meta min-w-0 truncate text-(length:--pub-text-sm)/6 max-lg:hidden">
                    <bdi>{card.typeLabel}</bdi>
                  </span>
                  <span className="pub-reveal-meta min-w-0 truncate text-(length:--pub-text-sm)/6 max-lg:hidden">
                    <bdi>{card.speakers || card.place}</bdi>
                  </span>
                </div>
                <PubChevron className="pub-reveal-chevron lg:mt-1" />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
