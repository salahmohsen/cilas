import { type Locale } from '@/i18n/routing'
import config from '@payload-config'
import { getPayload } from 'payload'
import { getLocale, getTranslations } from 'next-intl/server'

import { getPublicEvents } from '@/api/events.api'
import { EmptyState } from '@/components/arc/empty-state/empty-state'
import { EventCards } from '@/components/events/event-cards'
import { EventRows } from '@/components/events/event-rows'
import { EventsPagination } from '@/components/events/events-pagination'
import { Link } from '@/i18n/navigation'
import { localDigits } from '@/lib/digits'
import { toEventCard, venueOf } from '@/lib/event-cards'
import { orderEvents } from '@/lib/events'
import { pageAlternates } from '@/lib/seo'
import { locationUrl } from '@/lib/space-event'
import type { Event } from '@/payload-types'

export const revalidate = 60

/** Past events a page. */
const PAGE_SIZE = 12

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; page?: string }>
}) {
  const t = await getTranslations('Events')
  const locale = await getLocale()
  const selected = await searchParams
  const query = new URLSearchParams()
  if (selected.type) query.set('type', selected.type)
  const page = Number(selected.page)
  if (Number.isSafeInteger(page) && page > 1) query.set('page', String(page))
  return {
    title: t('title'),
    description: t('intro'),
    alternates: pageAlternates(`/events${query.size ? `?${query}` : ''}`, locale),
    ...(selected.type ? { robots: { index: false } } : {}),
  }
}

/**
 * The events, laid out as laravel.com/cloud/events: a header band with the
 * counts, the upcoming events as a strip of square cards, then the past ones
 * under a bar of kind tabs, as rows grouped by year. Tabs and pages are
 * links (`?type=`, `?page=`), so the archive works and is crawlable without
 * JavaScript.
 */
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ locale: Locale }>
  searchParams: Promise<{ type?: string; page?: string }>
}) {
  const [{ locale }, selected] = await Promise.all([params, searchParams])
  const [t, types, payload] = await Promise.all([
    getTranslations('Events'),
    getTranslations('Calendar.eventTypes'),
    getPayload({ config }),
  ])
  const now = new Date()
  const events = await getPublicEvents(payload, locale)
  const groups = orderEvents(events, now)
  const words = {
    type: (type: Event['event_type']) => types(type),
    dateSoon: t('dateSoon'),
    online: t('online'),
  }
  const card = (event: Event) => toEventCard(event, { now, locale, words })

  // The kinds the past holds, in the order they first appear (newest first).
  const kinds = [...new Set(groups.past.map((event) => event.event_type))]
  const type = kinds.find((kind) => kind === selected.type)
  const past = groups.past.filter((event) => !selected.type || event.event_type === selected.type)
  const pageCount = Math.max(1, Math.ceil(past.length / PAGE_SIZE))
  const asked = Number(selected.page)
  const page = Number.isSafeInteger(asked) && asked > 0 ? Math.min(asked, pageCount) : 1
  const rows = past.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map(card)

  const venues = new Set(events.flatMap((event) => venueOf(event)?.name ?? []))
  const online = events.filter((event) => locationUrl(event.online_url)).length
  const stats = [
    { key: 'upcoming', count: groups.upcoming.length },
    { key: 'past', count: groups.past.length },
    { key: 'venues', count: venues.size },
    { key: 'online', count: online },
  ] as const

  const tabs: Array<{ label: string; slug?: Event['event_type'] }> = [
    { label: t('allTypes') },
    ...kinds.map((kind) => ({ label: types(kind), slug: kind })),
  ]

  return (
    <>
      <header className="px-(--pub-content-padding) pt-12 pb-10 sm:pt-16 lg:px-(--pub-gutter) lg:pt-24 lg:pb-12">
        <h1 className="pub-study-title">{t('title')}</h1>
        <p className="pub-study-lead mt-5 text-pub-secondary">{t('intro')}</p>
        <div className="mt-8">
          <dl aria-label={t('stats.label')} className="pub-course-facts">
            {stats
              .filter(({ count }) => count > 0)
              .map(({ key, count }) => (
                <div key={key}>
                  <dt>{t(`stats.${key}`)}</dt>
                  <dd>{key === 'venues' ? localDigits(count, locale) : t('count', { count })}</dd>
                </div>
              ))}
          </dl>
        </div>
      </header>

      <section aria-labelledby="upcoming-events" className="pub-course-related">
        <div className="pub-course-related-head pub-course-pad">
          <h2 className="pub-course-h2" id="upcoming-events">
            {t('upcoming')}
          </h2>
        </div>
        {groups.upcoming.length ? (
          <EventCards action={t('viewEvent')} cards={groups.upcoming.map(card)} />
        ) : (
          <div className="border-t border-pub-rule px-(--pub-content-padding) py-12 lg:px-(--pub-gutter)">
            <EmptyState description={t('emptyText')} title={t('empty')} />
          </div>
        )}
      </section>

      {groups.undated.length ? (
        <section aria-labelledby="undated-events" className="pub-course-related">
          <div className="pub-course-related-head pub-course-pad">
            <h2 className="pub-course-h2" id="undated-events">
              {t('undated')}
            </h2>
          </div>
          <EventCards action={t('viewEvent')} cards={groups.undated.map(card)} />
        </section>
      ) : null}

      {groups.past.length ? (
        <section
          aria-labelledby="past-events-heading"
          className="pub-course-related scroll-mt-16"
          id="past-events"
        >
          <div className="pub-course-related-head pub-course-pad">
            <h2 className="pub-course-h2" id="past-events-heading">
              {t('past')}
            </h2>
          </div>
          <div className="pub-study-bar pub-article-bar border-y border-pub-rule">
            {tabs.length > 2 ? (
              <nav aria-label={t('filterBy')} className="pub-article-tabs">
                {tabs.map((tab) => (
                  <Link
                    aria-current={tab.slug === type ? 'page' : undefined}
                    href={tab.slug ? `/events?type=${tab.slug}#past-events` : '/events#past-events'}
                    key={tab.slug ?? ''}
                  >
                    <bdi>{tab.label}</bdi>
                  </Link>
                ))}
              </nav>
            ) : null}
            <p className="pub-study-bar-end font-mono text-(length:--pub-text-xs)/5 whitespace-nowrap text-pub-muted tabular-nums">
              {t('count', { count: past.length })}
            </p>
          </div>
          {rows.length ? (
            <EventRows action={t('viewEvent')} cards={rows} locale={locale} />
          ) : (
            <p className="px-(--pub-content-padding) py-12 text-(length:--pub-text-sm) text-pub-muted lg:px-(--pub-gutter)">
              {t('emptyType')}
            </p>
          )}
          {pageCount > 1 ? (
            <EventsPagination page={page} pageCount={pageCount} type={type} />
          ) : null}
        </section>
      ) : null}
    </>
  )
}
