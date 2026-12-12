'use client'

import type { ComponentProps } from 'react'

import { PublicCalendar } from '@/components/calendar/public-calendar'
import { PortalPageHeader } from '@/portal/lists/page-header'

/** The site's calendar under the tower's page header, with the feed as its action. */
export function PortalCalendar(props: Omit<ComponentProps<typeof PublicCalendar>, 'header'>) {
  return (
    <PublicCalendar
      {...props}
      header={({ title, feed }) => <PortalPageHeader title={title} actions={feed} />}
    />
  )
}
