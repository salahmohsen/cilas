'use client'

import type { ComponentProps } from 'react'

import { PublicCalendar } from '@/components/calendar/public-calendar'
import { PortalPageHeader } from '@/portal/lists/page-header'

/** The public calendar under the tower's page header, with its month and year jump as the toolbar. */
export function PortalCalendar(props: Omit<ComponentProps<typeof PublicCalendar>, 'header'>) {
  return (
    <PublicCalendar
      {...props}
      header={({ title, jump, feed }) => (
        <PortalPageHeader title={title} share actions={feed} toolbar={jump} />
      )}
    />
  )
}
