import Image from 'next/image'
import Link from 'next/link'

import { PubChevron } from '@/components/pub-chevron'
import { RisoTile, type RisoInk } from '@/components/riso-tile'
import type { EventCard } from '@/lib/event-cards'
import { focalPointStyle } from '@/lib/media-image'
import type { Event } from '@/payload-types'

/** The ink a coverless event's tile prints in, by kind: words, screen and stage, hands, doors. */
const EVENT_INKS: Record<Event['event_type'], RisoInk> = {
  talk: 'cobalt',
  panel: 'cobalt',
  book_discussion: 'cobalt',
  reading_group: 'cobalt',
  screening: 'vermilion',
  performance: 'vermilion',
  music: 'vermilion',
  workshop: 'olive',
  residency: 'olive',
  visit: 'olive',
  exhibition: 'obsidian',
  open_day: 'obsidian',
  other: 'obsidian',
}

/**
 * laravel.com/cloud/events' featured strip: square covers, edge to edge with
 * hairline-collapsed borders, the date and time in mono over the cover's top
 * corner. An event without a photograph prints its kind's risograph tile.
 */
export function EventCards({ cards, action }: { cards: EventCard[]; action: string }) {
  return (
    <div className="overflow-hidden border-t border-pub-rule">
      <ul className="pub-course-cards" role="list">
        {cards.map((card) => (
          <li className="pub-course-card" key={card.id}>
            <Link
              className="group flex h-full flex-col focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pub-ink"
              href={card.href}
            >
              <span
                className="pub-course-card-media pub-event-card-media"
                data-photo={card.image ? '' : undefined}
              >
                {card.image ? (
                  <Image
                    alt=""
                    className="object-cover"
                    fill
                    sizes="(min-width: 80rem) 426px, (min-width: 48rem) 50vw, 100vw"
                    src={card.image.src}
                    style={focalPointStyle(card.image)}
                  />
                ) : (
                  <span aria-hidden className="contents">
                    <RisoTile ink={EVENT_INKS[card.type]} label={card.typeLabel} />
                  </span>
                )}
                <span className="pub-event-card-when">
                  <time dateTime={card.day}>{card.dateLabel}</time>
                  {card.timeLabel ? <span>{card.timeLabel}</span> : null}
                </span>
              </span>
              <span className="pub-course-card-body">
                <span className="text-(length:--pub-text-xs)/5 text-pub-muted">
                  <bdi>{card.typeLabel}</bdi>
                  {card.place ? (
                    <>
                      {' · '}
                      <bdi>{card.place}</bdi>
                    </>
                  ) : null}
                </span>
                <h3 className="pub-course-card-title m-0 font-sans group-hover:underline">
                  <bdi>{card.title}</bdi>
                </h3>
                {card.excerpt || card.speakers ? (
                  <span
                    className="line-clamp-2 text-(length:--pub-text-sm)/6 text-pub-secondary rtl:text-right"
                    dir="auto"
                  >
                    {card.excerpt || card.speakers}
                  </span>
                ) : null}
                <span className="mt-auto inline-flex items-center gap-1 pt-6 text-(length:--pub-text-sm)/5 font-medium text-pub-ink">
                  <span className="hover-underline">{action}</span>
                  <PubChevron className="text-pub-secondary" />
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
