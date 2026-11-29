'use client'

import { BookOpen, Clock, MessagesSquare, Users } from 'lucide-react'
import Link from 'next/link'

import { Tooltip } from '@/components/arc/tooltip/tooltip'
import cover from '@/components/cover.module.css'
import type { SpaceKind } from '@/lib/spaces'
import type { SpaceLink } from '@/portal/nav/space-links'
import { SpaceCover, UnreadCircle } from '@/portal/nav/space-parts'
import { useSpaceUnread } from '@/portal/nav/space-unread'

import styles from './home.module.css'

const KIND_ICON = { community: MessagesSquare, cohort: Users, course: BookOpen } as const

/** A space as a tile: its cover fills it, with its kind on top and its name and last activity at the bottom. */
export function SpaceTile({
  space,
  kindName,
  activity,
}: {
  space: SpaceLink & { kind: SpaceKind }
  kindName: string
  /** "Active 2 hours ago", worded on the server so the two renders agree. */
  activity: string
}) {
  const count = useSpaceUnread(space.unread)
  const Kind = KIND_ICON[space.kind]
  return (
    <Tooltip content={<bdi>{space.label}</bdi>} clippedOnly>
      <Link href={space.href} className={`${styles.spaceCard} ${cover.ink}`}>
        <SpaceCover src={space.cover} sizes="232px" className={`${styles.art} ${cover.ground}`} />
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
  )
}
