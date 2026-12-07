import Image from 'next/image'
import { getLocale, getTranslations } from 'next-intl/server'

import { HomeSection } from '@/components/home/home-sidebar-layout'
import { PubChevron } from '@/components/pub-chevron'
import { Link } from '@/i18n/navigation'
import { localDigits } from '@/lib/digits'
import { eventTiming } from '@/lib/events'
import { focalPointStyle, mediaImage } from '@/lib/media-image'
import { detailPath } from '@/lib/paths'
import { leadText } from '@/lib/plaintext'
import { registrationStatus } from '@/lib/registration'
import { locationUrl } from '@/lib/space-event'
import type { Event } from '@/payload-types'

/**
 * The next events as full-bleed rows sharing `#writing`'s pure-CSS
 * cover-reveal hover animation (`.pub-reveal-*`): from 1024px five columns
 * aligned on the 7rem date track (date, title + unfolding excerpt/CTA, kind,
 * place, chevron); below, date, title, kind and place stack beside the chevron.
 */
export async function HomeEvents({ events, now }: { events: Event[]; now: Date }) {
  const [t, tEvents, types, locale] = await Promise.all([
    getTranslations('Home.sections.events'),
    getTranslations('Events'),
    getTranslations('Calendar.eventTypes'),
    getLocale(),
  ])
  return (
    <HomeSection
      action={{ label: t('all'), href: '/events' }}
      id="events"
      lead={t('lead')}
      rest={t('rest')}
    >
      <ul className="pub-bleed pub-reveal-rows" role="list">
        {events.map((event) => {
          const { day } = eventTiming(event, now)
          const cover =
            typeof event.cover_image === 'object' ? mediaImage(event.cover_image) : undefined
          const excerpt = leadText(event.subtitle, event.description, 160)
          const place = typeof event.place === 'object' ? event.place : null
          const online = Boolean(locationUrl(event.online_url))
          const venue = event.external_venue?.name || place?.name
          const location = venue || (online ? tEvents('online') : null)
          const rsvp =
            registrationStatus(event.registration, now) === 'open' &&
            (event.registration?.method === 'form' || event.registration?.method === 'external')
          const ctaLabel = rsvp ? t('rsvp') : t('view')
          return (
            <li
              className="pub-reveal-row pub-event-row-item"
              data-cover={cover ? '' : undefined}
              key={event.id}
            >
              {cover ? (
                <span aria-hidden className="pub-reveal-cover">
                  <Image
                    alt=""
                    className="object-cover"
                    decoding="async"
                    fill
                    loading="lazy"
                    sizes="(min-width: 80rem) 1065px, 100vw"
                    src={cover.src}
                    style={focalPointStyle(cover)}
                  />
                </span>
              ) : null}
              <div className="flex min-w-0 flex-col items-start gap-1 lg:contents">
                <span className="pub-reveal-meta font-mono text-(length:--pub-text-xs) leading-5 tabular-nums lg:text-(length:--pub-text-sm)/6">
                  {day ? localDigits(day.replaceAll('-', '.'), locale) : tEvents('dateSoon')}
                </span>
                <div className="pub-reveal-main">
                  <Link
                    className="pub-reveal-link text-(length:--pub-text-md) leading-6 font-medium"
                    href={detailPath('events', event.slug)}
                  >
                    <bdi>{event.title.trim()}</bdi>
                  </Link>
                  {excerpt ? (
                    <p className="pub-reveal-excerpt">
                      <bdi>{excerpt}</bdi>
                    </p>
                  ) : null}
                  <span aria-hidden className="pub-reveal-cta">
                    <span>{ctaLabel}</span>
                    <PubChevron />
                  </span>
                </div>
                <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2 lg:contents">
                  <span className="flex flex-wrap gap-1.5">
                    <span className="pub-reveal-chip">{types(event.event_type)}</span>
                    {online && venue ? (
                      <span className="pub-reveal-chip">{tEvents('online')}</span>
                    ) : null}
                  </span>
                  <span className="pub-reveal-meta max-w-full truncate text-(length:--pub-text-xs) leading-5 lg:text-end lg:text-(length:--pub-text-sm)/6">
                    {location ? <bdi>{location}</bdi> : null}
                  </span>
                </div>
              </div>
              <PubChevron className="pub-reveal-chevron lg:mt-1" />
            </li>
          )
        })}
      </ul>
    </HomeSection>
  )
}
