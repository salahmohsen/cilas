import { getTranslations } from 'next-intl/server'

import { PubChevron } from '@/components/pub-chevron'
import { RegisterLink } from '@/components/events/register-link'
import { EventCalendar } from '@/components/space/event-calendar'
import { venueOf } from '@/lib/event-cards'
import { eventGoogleUrl } from '@/lib/event-calendar'
import { eventTiming } from '@/lib/events'
import { mapEmbedUrl } from '@/lib/map-embed'
import { detailPath } from '@/lib/paths'
import { contributionLabel } from '@/lib/pricing'
import { registrationStatus } from '@/lib/registration'
import { absoluteUrl } from '@/lib/schema'
import { locationUrl } from '@/lib/space-event'
import type { Event } from '@/payload-types'

type EventWords = Awaited<ReturnType<typeof getTranslations<'Events'>>>
type SpaceWords = Awaited<ReturnType<typeof getTranslations<'Spaces'>>>

/**
 * Where Register leads while registration is open: the inline form below the
 * text, or the organiser's page in a new tab. Nothing for an unsafe address,
 * a form that is not set, or an event that is over.
 */
export const registerTarget = (event: Event, now: Date) => {
  const timing = eventTiming(event, now)
  const open = timing.status !== 'past' && registrationStatus(event.registration, now) === 'open'
  if (!open) return null
  const url = locationUrl(event.registration?.url)
  if (event.registration?.method === 'external' && url) return { href: url, external: true }
  if (event.registration?.method === 'form' && typeof event.registration.form === 'object')
    return event.registration.form ? { href: '#event-registration', external: false } : null
  return null
}

/** Registration that was set up but is not open, while the event is not over. */
export const registrationClosed = (event: Event, now: Date) =>
  eventTiming(event, now).status !== 'past' &&
  Boolean(event.registration?.method) &&
  registrationStatus(event.registration, now) !== 'open'

/** The Register button, counted as a `register_clicked` (the slug only). */
export function RegisterButton({
  event,
  target,
  label,
  wide = false,
}: {
  event: Event
  target: NonNullable<ReturnType<typeof registerTarget>>
  label: string
  wide?: boolean
}) {
  return (
    <RegisterLink
      className={wide ? 'pub-button pub-course-apply' : 'pub-button'}
      data-register=""
      data-size="lg"
      href={target.href}
      slug={event.slug}
      {...(target.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
    >
      {label}
      <PubChevron />
    </RegisterLink>
  )
}

type Props = {
  event: Event
  now: Date
  locale: string
  idPrefix: string
  /** The calendar and the place, or attending. */
  part: 'place' | 'attendance'
}

export async function EventLogistics(props: Props) {
  const [t, spaces] = await Promise.all([getTranslations('Events'), getTranslations('Spaces')])
  return EventLogisticsBody({ ...props, t, spaces })
}

/**
 * The event's practical blocks, each only when it has something to say:
 * adding it to a calendar (while upcoming), where it happens (the map, the
 * address, the online link), and attending (price, notes, Register or why
 * not). The dashed rail and the phone's blocks under the text both hold them.
 */
export async function EventLogisticsBody({
  event,
  now,
  locale,
  idPrefix,
  part,
  t,
  spaces,
}: Props & { t: EventWords; spaces: SpaceWords }) {
  const timing = eventTiming(event, now)
  const venue = venueOf(event)
  const mapUrl = locationUrl(venue?.map_url)
  const embed =
    part === 'place' && venue
      ? await mapEmbedUrl({ address: venue.address || null, mapUrl }, locale)
      : null
  const online = locationUrl(event.online_url)
  const target = registerTarget(event, now)
  const price = contributionLabel(event.pricing, { free: t('free'), locale })
  const over = timing.status === 'past'
  const closed = registrationClosed(event, now)
  const pageUrl = absoluteUrl(detailPath('events', String(event.slug), locale))
  const google = eventGoogleUrl(event, timing.meeting, pageUrl, {
    speakers: t('speakers'),
    agenda: t('agenda'),
    admission: t('admission'),
    online: t('online'),
    locale,
    free: t('free'),
  })
  const id = (name: string) => `${idPrefix}-${name}`
  const notes = Boolean(over || closed || price || event.pricing?.note)
  if (part === 'attendance')
    return notes || target ? (
      <section aria-labelledby={id('attendance')}>
        <h2 className="pub-course-rail-heading" id={id('attendance')}>
          {t('admission')}
        </h2>
        {notes ? (
          <div className="grid gap-1">
            {over ? <p className="pub-course-status">{t('ended')}</p> : null}
            {closed ? <p className="pub-course-status">{t('registrationClosed')}</p> : null}
            {price ? <p className="pub-course-fine tabular-nums">{price}</p> : null}
            {event.pricing?.note ? <p className="pub-course-fine">{event.pricing.note}</p> : null}
          </div>
        ) : null}
        {target ? (
          <div className={notes ? 'mt-5' : undefined}>
            <RegisterButton event={event} label={t('registerShort')} target={target} wide />
          </div>
        ) : null}
      </section>
    ) : null
  return (
    <>
      {timing.status === 'upcoming' ? (
        <section aria-label={t('calendar')} className="pub-event-calendar">
          <EventCalendar
            google={google}
            ics={detailPath('events', String(event.slug), locale, 'event.ics')}
            labelled
          />
        </section>
      ) : null}
      {venue || online ? (
        <section aria-labelledby={id('where')}>
          <h2 className="pub-course-rail-heading" id={id('where')}>
            {t('where')}
          </h2>
          {embed ? (
            <iframe
              className="pub-event-map"
              loading="lazy"
              referrerPolicy="no-referrer"
              src={embed}
              title={spaces('placeMap', { name: venue?.name || t('where') })}
            />
          ) : null}
          <div className="grid gap-1">
            {venue ? (
              <>
                <p
                  className="m-0 text-(length:--pub-text-sm)/5 font-medium text-pub-ink"
                  dir="auto"
                >
                  {venue.name}
                </p>
                {venue.address ? (
                  <p className="pub-course-fine" dir="auto">
                    {venue.address}
                  </p>
                ) : null}
                {!embed && mapUrl ? (
                  <a
                    className="pub-event-link"
                    href={mapUrl}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    <span className="hover-underline">{spaces('openInMaps')}</span> ↗
                  </a>
                ) : null}
              </>
            ) : null}
            {online ? (
              <a className="pub-event-link" href={online} rel="noopener noreferrer" target="_blank">
                <span className="hover-underline">{t('joinOnline')}</span> ↗
              </a>
            ) : null}
          </div>
        </section>
      ) : null}
    </>
  )
}
