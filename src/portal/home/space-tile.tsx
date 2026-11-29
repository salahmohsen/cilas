'use client'

import { BookOpen, Clock, MessagesSquare, Users } from 'lucide-react'
import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'

import { ContextMenu } from '@/components/arc/context-menu/context-menu'
import { Tooltip } from '@/components/arc/tooltip/tooltip'
import cover from '@/components/cover.module.css'
import { useSpaceMenuEntries } from '@/components/space/space-menu-entries'
import { isRtl } from '@/i18n/routing'
import { spacePanelHref, type SpaceMenuFacts } from '@/lib/space-menu'
import type { SpaceKind } from '@/lib/spaces'
import type { SpaceLink } from '@/portal/nav/space-links'
import { SpaceCover, UnreadCircle } from '@/portal/nav/space-parts'
import { useSpaceUnread } from '@/portal/nav/space-unread'

import styles from './home.module.css'

const KIND_ICON = { community: MessagesSquare, cohort: Users, course: BookOpen } as const

/**
 * A space as a tile: its cover fills it, with its kind on top and its name and
 * last activity at the bottom. Its context menu is the space page's menu; a
 * panel opens on that page.
 */
export function SpaceTile({
  space,
  kindName,
  activity,
}: {
  space: SpaceLink & { kind: SpaceKind; menu: SpaceMenuFacts }
  kindName: string
  /** "Active 2 hours ago", worded on the server so the two renders agree. */
  activity: string
}) {
  const count = useSpaceUnread(space.unread)
  const t = useTranslations('Spaces')
  const locale = useLocale()
  const entries = useSpaceMenuEntries({
    ...space.menu,
    panel: (name) => ({ render: <Link href={spacePanelHref(space.href, name)} /> }),
  })
  const Kind = KIND_ICON[space.kind]
  return (
    <ContextMenu label={t('menu')} items={entries} dir={isRtl(locale) ? 'rtl' : 'ltr'}>
      <Tooltip content={<bdi>{space.label}</bdi>} clippedOnly>
        <Link href={space.href} className={`${styles.spaceCard} ${cover.ink} ${cover.edge}`}>
          <SpaceCover
            src={space.cover}
            sizes="232px"
            className={`${styles.art} ${cover.ground} ${cover.picture}`}
          />
          <span className={`${cover.scrim} ${styles.shade}`} aria-hidden="true" />
          <span className={styles.info}>
            <span className={styles.spaceName} data-clip>
              <bdi>{space.label}</bdi>
              {count && <span className="sr-only">{count.spoken}</span>}
            </span>{' '}
            <span className={styles.fact}>
              <Clock size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>{activity}</span>
            </span>
          </span>{' '}
          <span className={`${styles.kind} ${cover.glass}`} data-space-kind>
            <Kind size={13} strokeWidth={1.75} aria-hidden="true" />
            <span>{kindName}</span>
          </span>
          {count && (
            <span className={styles.unread}>
              <UnreadCircle shown={count.shown} />
            </span>
          )}
        </Link>
      </Tooltip>
    </ContextMenu>
  )
}
