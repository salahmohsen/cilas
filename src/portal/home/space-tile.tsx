'use client'

import { BookOpen, Clock, MessagesSquare, Users } from 'lucide-react'
import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import { useRef } from 'react'

import { ContextMenu } from '@/components/arc/context-menu/context-menu'
import { Tooltip } from '@/components/arc/tooltip/tooltip'
import { RisoTile, WRITING_FIGURES } from '@/components/riso-tile'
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

/** A tile without a cover prints the public site's tile on bare paper, with one figure per kind. */
const KIND_FIGURE: Record<SpaceKind, string> = {
  community: WRITING_FIGURES.vermilion,
  cohort: WRITING_FIGURES.cobalt,
  course: WRITING_FIGURES.olive,
}

/**
 * A space as a tile in two parts: its cover (or the paper tile without one) over its kind, unread
 * count, name and last activity. Its context menu is the space page's menu; a panel opens in place
 * once the menu is gone.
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
        <Link href={space.href} className={styles.spaceCard}>
          <SpaceCover
            src={space.cover}
            sizes="224px"
            className={styles.art!}
            fallback={<RisoTile ink="paper" figure={KIND_FIGURE[space.kind]} />}
          />
          <span className={styles.info}>
            <span className={styles.spaceName} data-clip>
              <bdi>{space.label}</bdi>
              {count && <span className="sr-only">{count.spoken}</span>}
            </span>{' '}
            <span className={styles.fact}>
              <Clock size={12} strokeWidth={1.75} aria-hidden="true" />
              <span>
                {status ? th(status === 'opening' ? 'panelOpening' : 'panelFailed') : activity}
              </span>
            </span>{' '}
            <span className={styles.spaceMeta}>
              <span className={styles.kind} data-space-kind>
                <Kind size={12} strokeWidth={1.75} aria-hidden="true" />
                <span>{kindName}</span>
              </span>
              {count && (
                <span className={styles.unread}>
                  <UnreadCircle shown={count.shown} />
                </span>
              )}
            </span>
          </span>
        </Link>
      </Tooltip>
    </ContextMenu>
  )
}
