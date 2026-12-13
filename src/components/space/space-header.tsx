import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'

import { RisoTile } from '@/components/riso-tile'
import type { SpaceKind } from '@/lib/spaces'
import { SpaceCover } from '@/portal/nav/space-parts'

import { SPACE_FIGURES } from './space-figures'
import styles from './space.module.css'

/**
 * A space's head, as laravel.com's Laracon hero sets words on a picture: the cover fills the head, dimmed, with a shade under the
 * words; open or archived, the title and the members at its bottom start, and the space menu on its own plate at the top end. A
 * space with no cover prints the obsidian tile with its kind's figure, which needs no shade.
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
    <header className={styles.spaceHead} data-cover={cover ? '' : undefined}>
      <SpaceCover
        src={cover}
        preload
        sizes="100vw"
        className={styles.headCover!}
        fallback={<RisoTile ink="obsidian" figure={SPACE_FIGURES[kind]} />}
      />
      <div className={styles.headWords}>
        <p className={styles.headStatus} data-archived={archived || undefined}>
          {t(archived ? 'archived' : 'open')}
        </p>
        <h1 className={styles.headTitle}>
          <bdi>{title}</bdi>
        </h1>
        {members}
      </div>
      {menu}
    </header>
  )
}
