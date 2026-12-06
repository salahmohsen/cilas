'use client'

import Image from 'next/image'
import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'

import { Tooltip } from '@/components/arc/tooltip/tooltip'
import coverStyles from '@/components/cover.module.css'

import styles from './space.module.css'

/**
 * A space's head: its cover under the shared scrim, the title with a dot that
 * says whether the space is open, the members and the space menu.
 */
export function SpaceHeader({
  title,
  cover,
  archived,
  members,
  menu,
}: {
  title: string
  cover: string
  archived: boolean
  members: ReactNode
  menu: ReactNode
}) {
  const t = useTranslations('Spaces')
  const status = t(archived ? 'archived' : 'open')
  return (
    <header className={`${styles.spaceHead} ${coverStyles.ink} ${coverStyles.edge}`}>
      <span
        className={`${styles.headCover} ${coverStyles.ground} ${coverStyles.picture}`}
        aria-hidden="true"
      >
        <Image src={cover} alt="" fill priority sizes="(min-width: 90rem) 86rem, 100vw" />
        <span className={coverStyles.scrim} />
      </span>
      {menu}
      <div className={styles.headBottom}>
        <div className={`${styles.headTitleRow} ${coverStyles.titleSlot}`}>
          <div className={coverStyles.titleBlock}>
            <h1 className={`${styles.headTitle} ${coverStyles.title}`}>
              <bdi>{title}</bdi>
            </h1>
            <Tooltip content={status} describes={false}>
              <span
                className={styles.headStatus}
                role="img"
                aria-label={status}
                tabIndex={0}
                data-archived={archived || undefined}
              />
            </Tooltip>
          </div>
        </div>
        {members}
      </div>
    </header>
  )
}
