import { getLocale, getTranslations } from 'next-intl/server'

import { HomeSection } from '@/components/home/home-sidebar-layout'
import { PubChevron } from '@/components/pub-chevron'
import { Link } from '@/i18n/navigation'
import { localDigits } from '@/lib/digits'
import { eventTiming } from '@/lib/events'
import { detailPath } from '@/lib/paths'
import { registrationStatus } from '@/lib/registration'
import { locationUrl } from '@/lib/space-event'
import type { Event } from '@/payload-types'

/**
 * The next events as laravel.com's table of rows: date, title, kind, place,
 * and "RSVP" where registration is open. Under the pointer the other rows
 * fade (`.pub-row-focus`). From 1024px a row is five columns; below, the
 * date, title and kind stack beside the chevron.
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
      <ul className="pub-row-focus" role="list">
        {events.map((event) => {
          const { day } = eventTiming(event, now)
          const place = typeof event.place === 'object' ? event.place : null
          const online = Boolean(locationUrl(event.online_url))
          const venue = event.external_venue?.name || place?.name
          const rsvp =
            registrationStatus(event.registration, now) === 'open' &&
            (event.registration?.method === 'form' || event.registration?.method === 'external')
          return (
            <li className="border-b border-pub-rule last:border-b-0" key={event.id}>
              <Link
                className="home-event-row group focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pub-ink"
                href={detailPath('events', event.slug)}
              >
                <span className="flex min-w-0 flex-col items-start gap-1 lg:contents">
                  <span className="font-mono text-(length:--pub-text-xs) leading-5 text-pub-secondary tabular-nums lg:text-sm/5">
                    {day ? localDigits(day.replaceAll('-', '.'), locale) : tEvents('dateSoon')}
                  </span>
                  <span
                    className="text-(length:--pub-text-md) leading-normal font-medium text-pub-ink lg:line-clamp-2"
                    dir="auto"
                  >
                    {event.title.trim()}
                  </span>
                  <span className="flex min-w-0 flex-wrap items-center gap-2 lg:contents">
                    <span className="flex flex-wrap gap-1.5 lg:-ms-1.5">
                      <Chip>{types(event.event_type)}</Chip>
                      {online && venue ? <Chip>{tEvents('online')}</Chip> : null}
                    </span>
                    <span className="max-w-full truncate text-(length:--pub-text-xs) leading-5 text-pub-secondary lg:text-sm/5">
                      {venue || (online ? tEvents('online') : null)}
                    </span>
                  </span>
                </span>
                <span className="flex items-center justify-end gap-1 text-sm/5 font-medium text-pub-secondary">
                  <span className="opacity-0 transition-opacity duration-100 ease-out group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none max-lg:hidden">
                    {rsvp ? t('rsvp') : t('view')}
                  </span>
                  <PubChevron className="group-hover:translate-x-px rtl:group-hover:-translate-x-px" />
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </HomeSection>
  )
}

/** A square chip, as laravel.com's: muted text on the subtle ground. */
function Chip({ children }: { children: string }) {
  return (
    <span className="inline-flex w-fit items-center bg-pub-surface-subtle px-1.5 py-0.5 text-(length:--pub-text-xs) leading-normal whitespace-nowrap text-pub-muted">
      {children}
    </span>
  )
}
