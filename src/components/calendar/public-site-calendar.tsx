'use client'

import { useTranslations } from 'next-intl'
import type { ComponentProps } from 'react'

import { PublicCalendar } from '@/components/calendar/public-calendar'

/** The calendar in the site's frame, under a compact title band. */
export function PublicSiteCalendar(props: Omit<ComponentProps<typeof PublicCalendar>, 'header'>) {
  const t = useTranslations('Calendar')
  return (
    <div className="pub-calendar">
      <PublicCalendar
        {...props}
        header={({ title, feed }) => (
          <header className="pub-calendar-head border-b border-pub-rule px-(--pub-content-padding) pt-8 pb-6 lg:px-(--pub-gutter) lg:pt-10 lg:pb-8">
            <div className="min-w-0">
              <h1 className="pub-calendar-title">{title}</h1>
              <p className="pub-calendar-intro mt-2 text-pub-muted">{t('intro')}</p>
            </div>
            <div className="pub-calendar-feed">{feed}</div>
          </header>
        )}
      />
    </div>
  )
}
