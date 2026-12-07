import { type Locale } from '@/i18n/routing'
import config from '@payload-config'
import { getPayload } from 'payload'
import { getTranslations } from 'next-intl/server'

import { getPublicEvents } from '@/api/events.api'
import { PubChevron } from '@/components/pub-chevron'
import { Link } from '@/i18n/navigation'
import { toEventCard } from '@/lib/event-cards'
import { otherUpcomingEvents } from '@/lib/events'
import type { Event } from '@/payload-types'

import { EventCards } from './event-cards'

/** The end of an event's page: up to three other upcoming events, as the index's strip. */
export async function UpcomingEvents({
  currentId,
  locale,
  now,
}: {
  currentId: number
  locale: Locale
  now: Date
}) {
  const [payload, t, types] = await Promise.all([
    getPayload({ config }),
    getTranslations('Events'),
    getTranslations('Calendar.eventTypes'),
  ])
  const events = otherUpcomingEvents(await getPublicEvents(payload, locale), currentId, now)
  if (!events.length) return null
  const words = {
    type: (type: Event['event_type']) => types(type),
    dateSoon: t('dateSoon'),
    online: t('online'),
  }
  return (
    <section aria-labelledby="other-upcoming-events" className="pub-course-related">
      <div className="pub-course-related-head pub-course-pad">
        <h2 className="pub-course-h2" id="other-upcoming-events">
          {t('moreUpcoming')}
        </h2>
        <Link
          className="group inline-flex items-center gap-1 text-(length:--pub-text-sm)/5 font-medium text-pub-ink"
          href="/events"
        >
          <span className="hover-underline">{t('seeAll')}</span>
          <PubChevron className="text-pub-secondary" />
        </Link>
      </div>
      <EventCards
        action={t('viewEvent')}
        cards={events.map((event) => toEventCard(event, { now, locale, words }))}
      />
    </section>
  )
}
