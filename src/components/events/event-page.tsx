import Image from 'next/image'
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { formatDay, formatTimeRange, toMinutes } from '@/components/calendar/ui/calendar-time'
import { AvatarFallback } from '@/components/arc/lib/avatar-fallback'
import { CourseRail } from '@/components/course/course-rail'
import { CourseToc } from '@/components/course/course-toc'
import { CoverImage } from '@/components/cover-image'
import { eventDescriptionField } from '@/components/events/event-description-field'
import {
  EventLogistics,
  RegisterButton,
  registerTarget,
  registrationClosed,
} from '@/components/events/event-logistics'
import { UpcomingEvents } from '@/components/events/upcoming-events'
import { PayloadForm } from '@/components/forms/payload-form'
import { photoOf } from '@/components/person/contributors'
import { PubChevron } from '@/components/pub-chevron'
import { RefreshRouteOnSave } from '@/components/RefreshRouteOnSave'
import { ResolvedRichTextField as RichTextField } from '@/components/resolved-rich-text-field'
import { RichTextField as PlainRichText } from '@/components/RichTextField'
import { Schema } from '@/components/schema'
import { ShareBar } from '@/components/share-bar'
import { publicForm } from '@/forms/public-form'
import { Link } from '@/i18n/navigation'
import { type Locale } from '@/i18n/routing'
import { personAvatarSeed } from '@/lib/avatar'
import { timeDir } from '@/lib/digits'
import { venueOf } from '@/lib/event-cards'
import { eventSchema } from '@/lib/event-schema'
import { eventTiming } from '@/lib/events'
import { focalPointStyle } from '@/lib/media-image'
import { detailPath } from '@/lib/paths'
import { contributionLabel } from '@/lib/pricing'
import { expandSchedule, isOnCalendar } from '@/lib/schedule'
import { breadcrumbSchema } from '@/lib/schema'
import { locationUrl } from '@/lib/space-event'
import { textDirection } from '@/lib/text-direction'
import type { Event } from '@/payload-types'

/** The cover's width: the two-thirds column from 1024px, the padded column below it (as the course page's). */
const COVER_SIZES =
  '(min-width: 80rem) 48.25rem, (min-width: 64rem) calc(66.67vw - 5rem), (min-width: 48rem) calc(100vw - 6rem), calc(100vw - 3rem)'

/**
 * One event, as the course and article pages: a header band (breadcrumb,
 * title, Register and every fact, once), then the text in two thirds beside a
 * dashed rail with "On this page", the calendar, the place, the speakers,
 * sharing and attending; then the next events. The live preview renders the
 * same page with its form switched off.
 */
export async function EventPage({
  event,
  locale,
  preview = false,
}: {
  event: Event
  locale: Locale
  preview?: boolean
}) {
  const [t, types, share, meta] = await Promise.all([
    getTranslations('Events'),
    getTranslations('Calendar.eventTypes'),
    getTranslations('Share'),
    getTranslations('Meta'),
  ])
  const path = detailPath('events', String(event.slug), locale)
  const schema = eventSchema({ event, locale, siteName: meta('siteName') })
  const crumbs = breadcrumbSchema([
    { name: meta('siteName'), path: `/${locale}` },
    { name: t('title'), path: `/${locale}/events` },
    { name: event.title, path },
  ])
  const now = new Date()
  const timing = eventTiming(event, now)
  const over = timing.status === 'past'
  const target = registerTarget(event, now)
  const form =
    typeof event.registration?.form === 'object' && event.registration.form
      ? publicForm(event.registration.form)
      : null
  const inlineForm = target && !target.external ? form : null
  const meetings = isOnCalendar(event.schedule) ? expandSchedule(event.schedule) : []
  const time = (start: string, end: string) => (
    <span className="whitespace-nowrap tabular-nums" dir={timeDir(locale)}>
      {formatTimeRange(toMinutes(start), toMinutes(end), locale)}
    </span>
  )
  const longDay = (day: string) =>
    formatDay(day, locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const speakers = (event.speakers ?? []).flatMap((speaker, i) =>
    typeof speaker.person === 'object' && speaker.person?.slug
      ? [{ person: speaker.person, role: speaker.role, key: speaker.id || String(i) }]
      : [],
  )
  const venue = venueOf(event)
  const price = contributionLabel(event.pricing, { free: t('free'), locale })
  const cover =
    typeof event.cover_image === 'object' && event.cover_image?.url ? event.cover_image : null

  const facts: Array<{ key: string; label: string; value: ReactNode }> = [
    {
      key: 'when',
      label: t('when'),
      value: timing.day ? (
        <>
          <span className="block">{longDay(timing.day)}</span>
          {timing.meeting ? (
            <span className="block">
              {time(timing.meeting.start_time, timing.meeting.end_time)}
            </span>
          ) : null}
        </>
      ) : (
        t('dateSoon')
      ),
    },
    ...(venue?.name || locationUrl(event.online_url)
      ? [
          {
            key: 'where',
            label: t('where'),
            value: <bdi>{venue?.name || t('online')}</bdi>,
          },
        ]
      : []),
    ...(price ? [{ key: 'price', label: t('admission'), value: price }] : []),
    { key: 'type', label: t('type'), value: types(event.event_type) },
  ]

  const sections = [
    ...(event.description ? [{ id: 'event-about', label: t('about') }] : []),
    ...(meetings.length > 1 ? [{ id: 'event-schedule', label: t('schedule') }] : []),
    ...(speakers.length ? [{ id: 'event-speakers', label: t('speakers') }] : []),
    ...(event.agenda?.length ? [{ id: 'event-programme', label: t('agenda') }] : []),
    ...(inlineForm ? [{ id: 'event-registration', label: t('registerShort') }] : []),
  ]

  const notes: Record<string, ReactNode> = {}
  for (const block of inlineForm?.fields ?? [])
    if (block.blockType === 'message' && block.message && block.id)
      notes[block.id] = <RichTextField data={block.message} />

  const logistics = { event, locale, now }
  const shareBar = <ShareBar label={share('event')} path={path} title={event.title} />

  return (
    <div className="pub-course">
      {preview ? <RefreshRouteOnSave /> : null}
      <Schema data={schema ? [schema, crumbs] : [crumbs]} />
      <article aria-labelledby="event-title">
        <header className="pub-course-band pub-course-pad">
          <nav aria-label={t('breadcrumb')}>
            <ol className="pub-course-crumbs" role="list">
              <li>
                <Link href="/events">{t('title')}</Link>
              </li>
              <li aria-hidden>/</li>
              <li>
                <Link className="text-pub-ink" href={`/events?type=${event.event_type}`}>
                  {types(event.event_type)}
                </Link>
              </li>
            </ol>
          </nav>
          <h1 className="pub-course-title" dir="auto" id="event-title">
            {event.title}
          </h1>
          {event.subtitle ? (
            <p className="pub-course-lead" dir="auto">
              {event.subtitle}
            </p>
          ) : null}
          <div className="pub-course-actions">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              {target ? (
                <RegisterButton event={event} label={t('registerShort')} target={target} />
              ) : over ? (
                <p className="pub-course-status">{t('ended')}</p>
              ) : registrationClosed(event, now) ? (
                <p className="pub-course-status">{t('registrationClosed')}</p>
              ) : null}
            </div>
            <dl className="pub-course-facts">
              {facts.map(({ key, label, value }) => (
                <div key={key}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </header>

        <div className="pub-course-split">
          <div className="pub-course-main pub-course-pad">
            {cover?.url ? (
              <CoverImage
                alt={cover.alt ?? ''}
                className="pub-course-cover"
                focal={cover}
                height={cover.height || 600}
                preload
                sizes={COVER_SIZES}
                src={cover.url}
                width={cover.width || 800}
              />
            ) : null}
            <div className="pub-course-measure pub-event-measure">
              {event.description ? (
                <section aria-labelledby="event-about" className="pub-event-section">
                  <h2 className="pub-course-h2" id="event-about">
                    {t('about')}
                  </h2>
                  <div className="rtl:text-right" dir="auto">
                    <RichTextField
                      {...eventDescriptionField(event.description)}
                      className="article-prose pub-course-prose mt-4"
                    />
                  </div>
                </section>
              ) : null}

              {meetings.length > 1 ? (
                <section aria-labelledby="event-schedule" className="pub-event-section">
                  <h2 className="pub-course-h2" id="event-schedule">
                    {t('schedule')}
                  </h2>
                  <ul className="pub-event-list" role="list">
                    {meetings.map((m) => (
                      <li key={`${m.date}-${m.start_time}`}>
                        <time dateTime={m.date}>{longDay(m.date)}</time>
                        {time(m.start_time, m.end_time)}
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              {speakers.length ? (
                <section aria-labelledby="event-speakers" className="pub-event-section">
                  <h2 className="pub-course-h2" id="event-speakers">
                    {t('speakers')}
                  </h2>
                  <ul className="mt-6 grid gap-8" role="list">
                    {speakers.map(({ person, role, key }) => {
                      const photo = photoOf(person)
                      const href = detailPath('people', String(person.slug))
                      return (
                        <li className="pub-course-fellow" key={key}>
                          <Link
                            aria-hidden
                            className="pub-course-fellow-photo"
                            href={href}
                            tabIndex={-1}
                          >
                            {photo ? (
                              <Image
                                alt=""
                                height={72}
                                loading="lazy"
                                sizes="72px"
                                src={photo}
                                style={focalPointStyle(
                                  typeof person.photo === 'object' ? person.photo : undefined,
                                )}
                                width={72}
                              />
                            ) : (
                              <AvatarFallback seed={personAvatarSeed(person.id)} />
                            )}
                          </Link>
                          <div className="min-w-0">
                            <h3 className="pub-course-fellow-name">
                              <Link className="group inline-flex items-center gap-1" href={href}>
                                <span className="hover-underline" dir={textDirection(person.name)}>
                                  {person.name}
                                </span>
                                <PubChevron className="text-pub-secondary" />
                              </Link>
                            </h3>
                            {role ? (
                              <p className="pub-course-fellow-role" dir="auto">
                                {role}
                              </p>
                            ) : null}
                            {person.bio ? (
                              <div className="pub-course-fellow-bio" dir="auto">
                                <PlainRichText className="grid gap-3" data={person.bio} plain />
                              </div>
                            ) : null}
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                </section>
              ) : null}

              {event.agenda?.length ? (
                <section aria-labelledby="event-programme" className="pub-event-section">
                  <h2 className="pub-course-h2" id="event-programme">
                    {t('agenda')}
                  </h2>
                  <ul className="pub-event-list" role="list">
                    {event.agenda.map((item, i) => (
                      <li key={item.id || i}>
                        {time(item.start_time, item.end_time)}
                        <span dir="auto">{item.title}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              {inlineForm ? (
                <section
                  aria-labelledby="event-registration-heading"
                  className="pub-event-section"
                  id="event-registration"
                >
                  <h2 className="pub-course-h2" id="event-registration-heading">
                    {t('register')}
                  </h2>
                  <div className="pub-form mt-6">
                    <PayloadForm
                      back={{ href: '/events', label: t('all') }}
                      confirmation={
                        inlineForm.confirmationMessage ? (
                          <RichTextField data={inlineForm.confirmationMessage} />
                        ) : null
                      }
                      disabled={preview}
                      form={inlineForm}
                      notes={notes}
                    />
                  </div>
                </section>
              ) : null}

              <div className="pub-event-aside lg:hidden">
                <EventLogistics {...logistics} idPrefix="event-narrow" part="place" />
                <section aria-labelledby="event-share">
                  <h2 className="pub-course-rail-heading" id="event-share">
                    {share('event')}
                  </h2>
                  <div className="pub-course-share">{shareBar}</div>
                </section>
                <EventLogistics {...logistics} idPrefix="event-narrow" part="attendance" />
              </div>
            </div>
          </div>

          <aside aria-label={t('details')} className="pub-course-rail max-lg:hidden">
            <CourseRail>
              {sections.length >= 2 ? (
                <div>
                  <CourseToc heading={t('onThisPage')} sections={sections} />
                </div>
              ) : null}
              <EventLogistics {...logistics} idPrefix="event-wide" part="place" />
              {speakers.length ? (
                <section aria-labelledby="event-speakers-wide">
                  <h2 className="pub-course-rail-heading" id="event-speakers-wide">
                    {t('speakers')}
                  </h2>
                  <ul className="grid gap-4" role="list">
                    {speakers.map(({ person, role, key }) => {
                      const photo = photoOf(person)
                      return (
                        <li className="pub-course-person" key={key}>
                          <span aria-hidden className="pub-course-avatar">
                            {photo ? (
                              <Image
                                alt=""
                                height={40}
                                sizes="40px"
                                src={photo}
                                style={focalPointStyle(
                                  typeof person.photo === 'object' ? person.photo : undefined,
                                )}
                                width={40}
                              />
                            ) : (
                              <AvatarFallback seed={personAvatarSeed(person.id)} />
                            )}
                          </span>
                          <span className="min-w-0">
                            <Link
                              className="pub-course-person-name"
                              href={detailPath('people', String(person.slug))}
                            >
                              <span className="hover-underline" dir={textDirection(person.name)}>
                                {person.name}
                              </span>
                            </Link>
                            {role ? (
                              <span className="pub-course-person-role" dir="auto">
                                {role}
                              </span>
                            ) : null}
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                </section>
              ) : null}
              <section aria-labelledby="event-share-wide">
                <h2 className="pub-course-rail-heading" id="event-share-wide">
                  {share('event')}
                </h2>
                <div className="pub-course-share">{shareBar}</div>
              </section>
              <EventLogistics {...logistics} idPrefix="event-wide" part="attendance" />
            </CourseRail>
          </aside>
        </div>
      </article>
      <UpcomingEvents currentId={event.id} locale={locale} now={now} />
    </div>
  )
}
