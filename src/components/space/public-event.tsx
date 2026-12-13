import { getTranslations } from 'next-intl/server'

import { QuietTag } from '@/portal/lists/status-tags'
import { eventOver } from '@/lib/space-event'
import type { SpaceEventItem } from '@/lib/spaces-data'

import { EventFace } from './event-details'

/**
 * A public event of the course in the Events tab: the same face as an event
 * post, marked as public, without answers, since a public event takes none here.
 */
export async function PublicEvent({
  item,
  now,
}: {
  item: Extract<SpaceEventItem, { type: 'public' }>
  /** When the page rendered */
  now: string
}) {
  const t = await getTranslations('SpacePost')
  return (
    <EventFace
      title={item.title}
      cover={null}
      startsAt={item.startsAt}
      endsAt={item.endsAt}
      over={eventOver(item.startsAt, item.endsAt, new Date(now))}
      location={item.place}
      label={t('publicEventAria', { title: item.title })}
      tag={<QuietTag>{t('publicEvent')}</QuietTag>}
    />
  )
}
