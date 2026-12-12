'use client'

import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'

import { RisoTile } from '@/components/riso-tile'
import type { SpaceKind } from '@/lib/spaces'
import { SpaceCover } from '@/portal/nav/space-parts'

import { SPACE_FIGURES } from './space-figures'
import styles from './space.module.css'

/**
 * A space's head, as the public course page sets one: the cover (or the paper tile without one)
 * beside the title, whether the space is open in words, the members and the space menu. No words
 * sit on the picture, so it needs no shade.
 */
export function SpaceHeader({
  title,
  kind,
  cover,
  archived,
  members,
  menu,
}: {
  title: string
  kind: SpaceKind
  cover: string | null
  archived: boolean
  members: ReactNode
  menu: ReactNode
}) {
  const t = useTranslations('Spaces')
  return (
    <header className={styles.spaceHead}>
      <SpaceCover
        src={cover}
        preload
        sizes="(min-width: 720px) 288px, 100vw"
        className={styles.headCover!}
        fallback={<RisoTile ink="paper" figure={SPACE_FIGURES[kind]} />}
      />
      <div className={styles.headWords}>
        <h1 className={styles.headTitle}>
          <bdi>{title}</bdi>
        </h1>
        <div className={styles.headFacts}>
          <span className={styles.headStatus} data-archived={archived || undefined}>
            {t(archived ? 'archived' : 'open')}
          </span>
          {members}
        </div>
      </div>
      {menu}
    </header>
  )
}
