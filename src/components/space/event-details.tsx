import type { DateTimeFormatOptions } from 'next-intl'
import { getFormatter, getLocale, getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { QuietTag } from '@/portal/lists/status-tags'
import { CAIRO, cairoDay } from '@/lib/cairo-day'
import { meetingService, placeHost } from '@/lib/event-place'
import { googleCalendarUrl, locationUrl } from '@/lib/space-event'
import { absoluteUrl } from '@/lib/schema'
import type { RsvpView } from '@/lib/spaces-data'

import { EventAnswers } from './event-answers'
import { EventCalendar } from './event-calendar'
import type { PersonCard } from '@/lib/space-members'
import styles from './space.module.css'

export type EventCover = { url: string; tone: string | null; alt?: string }

/**
 * When an event is, in Cairo time (ADR 0002): the day (with the year only when
 * it is not this year), and the time or range with the zone. An end on another
 * day reads "until …".
 */
async function eventWhen(startsAt: string, endsAt: string | null) {
  const [t, format, locale] = await Promise.all([
    getTranslations('SpacePost'),
    getFormatter(),
    getLocale(),
  ])
  const date = new Date(startsAt)
  const sameDay = !endsAt || cairoDay(endsAt) === cairoDay(startsAt)
  const thisYear =
    cairoDay(startsAt)?.slice(0, 4) === cairoDay(new Date().toISOString())?.slice(0, 4)
  // Arabic reads 24-hour times (as the composer's picker shows them), each side of a range
  // set left to right so the digits do not swap places.
  const arabic = locale === 'ar'
  const clock: DateTimeFormatOptions = {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: CAIRO,
    ...(arabic ? { hour12: false } : {}),
  }
  const time =
    endsAt && sameDay ? (
      arabic ? (
        <bdi dir="ltr">
          {format.dateTime(date, clock)}–{format.dateTime(new Date(endsAt), clock)}
        </bdi>
      ) : (
        format.dateTimeRange(date, new Date(endsAt), clock)
      )
    ) : (
      format.dateTime(date, clock)
    )
  return {
    day: (
      <time dateTime={startsAt}>
        {format.dateTime(date, {
          timeZone: CAIRO,
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          ...(thisYear ? {} : { year: 'numeric' }),
        })}
      </time>
    ),
    time: (
      <>
        <span className={styles.eventClock}>{time}</span>
        {endsAt && !sameDay && (
          <time dateTime={endsAt} className={styles.eventClock}>
            {t('eventUntil', {
              when: format.dateTime(new Date(endsAt), {
                timeZone: CAIRO,
                weekday: 'short',
                day: 'numeric',
                month: 'short',
                ...clock,
              }),
            })}
          </time>
        )}
        <span className={styles.eventZone}>{t('cairoTime')}</span>
      </>
    ),
  }
}

/**
 * Where an event is. A web address reads as what it opens: the meeting
 * service, the place name read when the event was saved, or the host.
 */
async function eventWhere(location: string, place: string | null) {
  const t = await getTranslations('SpacePost')
  const url = locationUrl(location)
  const service = url ? meetingService(url) : null
  const name = !url
    ? location
    : service
      ? t(service === 'zoom' ? 'placeZoom' : service === 'meet' ? 'placeMeet' : 'placeTeams')
      : (place ?? placeHost(url))
  return url ? (
    <a href={url} target="_blank" rel="noopener noreferrer" className={styles.eventLink}>
      <bdi>{name}</bdi>
    </a>
  ) : (
    <bdi>{name}</bdi>
  )
}

/**
 * The face every event card in a space shares, in laravel.com's system (taste
 * T-069): the cover whole at its 16:9 crop, or a date tile beside the title;
 * the title with its tags; the day, time and place as a quiet facts row; the
 * event's words; then the answers and the calendar in one footer row.
 */
export async function EventFace({
  title,
  titleHref,
  headingLevel = 3,
  cover,
  startsAt,
  endsAt,
  over,
  location,
  place = null,
  label,
  tag,
  note,
  actions,
  description,
}: {
  title: string
  /** In the Events tab the name opens the post */
  titleHref?: string
  headingLevel?: 2 | 3
  cover: EventCover | null
  startsAt: string
  endsAt: string | null
  over: boolean
  /** A room, an address or a link; an event may have none */
  location: string | null
  /** The place name read on save, for a web address */
  place?: string | null
  label: string
  /** A tag that says what kind of event it is, such as Public event */
  tag?: ReactNode
  /** A quiet line under the facts, such as who started it */
  note?: ReactNode
  /** The answers and Add to calendar: the footer row, last */
  actions?: ReactNode
  /** The event's own words, under the facts */
  description?: ReactNode
}) {
  const [t, format] = await Promise.all([getTranslations('SpacePost'), getFormatter()])
  const Heading = headingLevel === 2 ? 'h2' : 'h3'
  const leaf = (options: DateTimeFormatOptions) =>
    format.dateTime(new Date(startsAt), { timeZone: CAIRO, ...options })
  const { day, time } = await eventWhen(startsAt, endsAt)
  return (
    <section className={styles.event} aria-label={label} data-over={over || undefined}>
      {cover && (
        // Private Spaces covers require the member's session, so this is a regular image.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          className={styles.eventCover}
          src={cover.url}
          alt={cover.alt ?? t('eventCoverAlt', { title })}
          decoding="async"
        />
      )}
      <header className={styles.eventHead}>
        {!cover && (
          <span className={styles.eventTile} aria-hidden="true">
            <span className={styles.eventTileMonth}>{leaf({ month: 'short' })}</span>
            <span className={styles.eventTileDay}>{leaf({ day: 'numeric' })}</span>
          </span>
        )}
        <Heading className={styles.eventTitle} dir="auto">
          {titleHref ? (
            <a href={titleHref} className={styles.eventTitleLink}>
              {title}
            </a>
          ) : (
            title
          )}
        </Heading>
        {(tag || over) && (
          <span className={styles.eventTags}>
            {tag}
            {over && <QuietTag>{t('eventEnded')}</QuietTag>}
          </span>
        )}
      </header>
      <dl className={styles.eventFacts}>
        <div>
          <dt>{t('eventDay')}</dt>
          <dd>{day}</dd>
        </div>
        <div>
          <dt>{t('eventTime')}</dt>
          <dd>{time}</dd>
        </div>
        {location && (
          <div>
            <dt>{t('eventLocation')}</dt>
            <dd>{await eventWhere(location, place)}</dd>
          </div>
        )}
      </dl>
      {note}
      {description}
      {actions && <div className={styles.eventActions}>{actions}</div>}
    </section>
  )
}

export type EventDetailsProps = {
  post: number
  title: string
  titleHref?: string
  headingLevel?: 2 | 3
  startsAt: string
  endsAt: string | null
  location: string
  /** The place name read on save, for a web address */
  place: string | null
  cover: EventCover | null
  rsvp: RsvpView | null
  /** The event has ended, as of when the page rendered */
  over: boolean
  /** Locked or archived: the answers can no longer change */
  closed: boolean
  /** The post's own page, for the calendar entry */
  href: string
  note?: ReactNode
  description?: ReactNode
  people?: Map<number, PersonCard>
  /** The reader's own face for the going list */
  me: { personId: number | null; name: string; photo: string | null }
}

/**
 * An event post's card: its name, when and where, the member's answer and who
 * is going, and Add to calendar until it is over. One layout for the feed, the post page and the
 * Events tab; changing the event is in the post's menu.
 */
export async function EventDetails({
  post,
  title,
  titleHref,
  headingLevel,
  startsAt,
  endsAt,
  location,
  place,
  cover,
  rsvp,
  over,
  closed,
  href,
  note,
  description,
  people,
  me,
}: EventDetailsProps) {
  const [t, locale] = await Promise.all([getTranslations('SpacePost'), getLocale()])
  return (
    <EventFace
      title={title}
      titleHref={titleHref}
      headingLevel={headingLevel}
      cover={cover}
      startsAt={startsAt}
      endsAt={endsAt}
      over={over}
      location={location}
      place={place}
      label={t('eventLabel')}
      note={note}
      description={description}
      actions={
        <>
          {rsvp && (
            <EventAnswers
              post={post}
              rsvp={rsvp}
              readOnly={over || closed}
              me={
                me.personId !== null
                  ? { personId: me.personId, name: me.name, photo: me.photo }
                  : null
              }
              people={people}
            />
          )}
          {!over && (
            <span className={styles.eventCalendar}>
              <EventCalendar
                google={googleCalendarUrl({
                  title,
                  startsAt,
                  endsAt,
                  location,
                  details: absoluteUrl(href),
                })}
                ics={`/api/space-events/${post}?locale=${locale}`}
                labelled
              />
            </span>
          )}
        </>
      }
    />
  )
}
