import { formatDay, formatTimeRange, toMinutes } from '@/components/calendar/ui/calendar-time'
import { listSeparator } from '@/lib/locale-format'
import { eventTiming, type EventTiming } from '@/lib/events'
import { mediaImage, type MediaImage } from '@/lib/media-image'
import { detailPath } from '@/lib/paths'
import { plainTextExcerpt } from '@/lib/plaintext'
import { locationUrl } from '@/lib/space-event'
import type { Event } from '@/payload-types'

/** One event as the public cards and rows print it: every label already in the page's language and digits. */
export type EventCard = {
  id: number
  href: string
  title: string
  type: Event['event_type']
  typeLabel: string
  status: EventTiming['status']
  /** The Cairo day it falls on (its next meeting while upcoming), ISO. */
  day?: string
  /** "Dec 13, 2026", or "Date to be announced". */
  dateLabel: string
  /** "Dec 13", the archive rows' date under their year heading. */
  monthDay?: string
  /** "7 – 10 PM", in the site's one time format. */
  timeLabel?: string
  /** The venue's name, or "Online" for an event held only online. */
  place?: string
  /** The speakers' names, in one line. */
  speakers: string
  excerpt: string
  image?: MediaImage
}

export type EventCardWords = {
  type: (type: Event['event_type']) => string
  dateSoon: string
  online: string
}

/** The venue an event names: its own external venue first, then the CILAS place. */
export const venueOf = (event: Event) => {
  const place = typeof event.place === 'object' ? event.place : null
  return event.external_venue?.name ? event.external_venue : place
}

export const toEventCard = (
  event: Event,
  { now, locale, words }: { now: Date; locale: string; words: EventCardWords },
): EventCard => {
  const timing = eventTiming(event, now)
  const meeting = timing.meeting
  const venue = venueOf(event)?.name
  const online = Boolean(locationUrl(event.online_url))
  return {
    id: event.id,
    href: detailPath('events', String(event.slug), locale),
    title: event.title.trim(),
    type: event.event_type,
    typeLabel: words.type(event.event_type),
    status: timing.status,
    day: timing.day,
    dateLabel: timing.day
      ? formatDay(timing.day, locale, { day: 'numeric', month: 'short', year: 'numeric' })
      : words.dateSoon,
    monthDay: timing.day
      ? formatDay(timing.day, locale, { day: 'numeric', month: 'short' })
      : undefined,
    timeLabel: meeting
      ? formatTimeRange(toMinutes(meeting.start_time), toMinutes(meeting.end_time), locale)
      : undefined,
    place: venue || (online ? words.online : undefined),
    speakers: (event.speakers ?? [])
      .flatMap(({ person }) => (typeof person === 'object' && person?.name ? [person.name] : []))
      .join(listSeparator(locale)),
    excerpt: plainTextExcerpt(event.description, 160),
    image: typeof event.cover_image === 'object' ? mediaImage(event.cover_image) : undefined,
  }
}

/** Past cards under their year headings, newest year first, keeping the given order inside each. */
export const byYear = (cards: EventCard[]) => {
  const years: Array<{ year: string; cards: EventCard[] }> = []
  for (const card of cards) {
    const year = card.day?.slice(0, 4) ?? ''
    const group = years.at(-1)
    if (group?.year === year) group.cards.push(card)
    else years.push({ year, cards: [card] })
  }
  return years
}
