'use client'

import { BookOpen, Clock, MessagesSquare, Users } from 'lucide-react'
import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import { useRef } from 'react'

import { ContextMenu } from '@/components/arc/context-menu/context-menu'
import { Tooltip } from '@/components/arc/tooltip/tooltip'
import cover from '@/components/cover.module.css'
import { useSpaceMenuEntries } from '@/components/space/space-menu-entries'
import { isRtl } from '@/i18n/routing'
import type { SpaceMenuFacts, SpacePanel } from '@/lib/space-menu'
import type { SpaceKind } from '@/lib/spaces'
import type { SpaceLink } from '@/portal/nav/space-links'
import { SpaceCover, UnreadCircle } from '@/portal/nav/space-parts'
import { useSpaceUnread } from '@/portal/nav/space-unread'

import styles from './home.module.css'
import { useSpacePanels } from './space-panels'

const KIND_ICON = { community: MessagesSquare, cohort: Users, course: BookOpen } as const

/**
 * A space as a tile: its cover fills it, with its kind on top and its name and
 * last activity at the bottom. Its context menu is the space page's menu; a
 * panel opens in place, once the menu is gone.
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
  const panels = useSpacePanels()
  const status = panels.statusOf(space.id)
  const th = useTranslations('Portal.home')
  const wanted = useRef<SpacePanel | null>(null)
  const entries = useSpaceMenuEntries({
    ...space.menu,
    panel: (name) => ({
      onPreload: panels.preload,
      onSelect: () => {
        wanted.current = name
      },
    }),
  })
  const Kind = KIND_ICON[space.kind]
  return (
    <ContextMenu
      label={t('menu')}
      items={entries}
      dir={isRtl(locale) ? 'rtl' : 'ltr'}
      onClosed={(opener) => {
        if (wanted.current) panels.open(space.id, wanted.current, opener)
        wanted.current = null
      }}
    >
      <Tooltip content={<bdi>{space.label}</bdi>} clippedOnly>
        <Link href={space.href} className={`${styles.spaceCard} ${cover.ink} ${cover.edge}`}>
          <SpaceCover
            src={space.cover}
            sizes="208px"
            className={`${styles.art} ${cover.ground} ${cover.picture}`}
          >
            <span className={cover.scrim} />
          </SpaceCover>
          <span className={styles.info}>
            <span className={cover.titleSlot}>
              <span className={cover.titleBlock}>
                <span className={`${styles.spaceName} ${cover.title}`} data-clip>
                  <bdi>{space.label}</bdi>
                  {count && <span className="sr-only">{count.spoken}</span>}
                </span>
              </span>
            </span>{' '}
            <span className={styles.fact}>
              <Clock size={12} strokeWidth={1.75} aria-hidden="true" />
              <span>
                {status ? th(status === 'opening' ? 'panelOpening' : 'panelFailed') : activity}
              </span>
            </span>
          </span>{' '}
          <span className={`${styles.kind} ${cover.glass}`} data-space-kind>
            <Kind size={12} strokeWidth={1.75} aria-hidden="true" />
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
