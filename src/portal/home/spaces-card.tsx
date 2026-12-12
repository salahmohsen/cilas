import { useFormatter, useTranslations } from 'next-intl'
import Link from 'next/link'

import { ScrollArea } from '@/components/arc/scroll-area/scroll-area'
import { PubChevron } from '@/components/pub-chevron'
import type { Locale } from '@/i18n/routing'
import { localDigits } from '@/lib/digits'
import type { SpaceMenuFacts } from '@/lib/space-menu'
import type { SpaceKind } from '@/lib/spaces'
import type { SpaceLink } from '@/portal/nav/space-links'
import needsStyles from '@/portal/needs/needs.module.css'

import quiet from '@/portal/theme/quiet-link.module.css'

import styles from './home.module.css'
import { SpaceList } from './space-list'
import { SpaceTile } from './space-tile'

/** One tile of "Your spaces": the nav row's data, what the space is, when it last had a post, and what its menu offers. */
export type SpaceCardData = SpaceLink & {
  kind: SpaceKind
  lastActivity: string | null
  menu: SpaceMenuFacts
}

/** "Your spaces": one horizontal row of hairline-collapsed architectural tiles, from the reading start. */
export function SpacesCard({
  spaces,
  student,
  locale,
}: {
  spaces: SpaceCardData[]
  student: boolean
  locale: Locale
}) {
  const t = useTranslations('Portal.home')
  const format = useFormatter()
  const activityOf = (lastActivity: string | null) =>
    lastActivity
      ? t('activeAgo', { time: format.relativeTime(new Date(lastActivity), new Date()) })
      : t('noPosts')
  return (
    <section aria-labelledby="home-spaces" className={styles.section}>
      <h2 id="home-spaces" className={styles.heading}>
        {t('spaces')}
        {spaces.length > 0 && (
          <span className={needsStyles.total}>{localDigits(spaces.length, locale)}</span>
        )}
      </h2>
      {spaces.length ? (
        <ScrollArea
          orientation="horizontal"
          snap="x mandatory"
          fade={0}
          scrollbars="auto"
          wheelToHorizontal={false}
          label={t('spacesList')}
          className={styles.scroller}
          viewportClassName={styles.scrollerViewport}
        >
          <SpaceList className={styles.spaces!}>
            {spaces.map((space) => (
              <li key={space.id}>
                <SpaceTile
                  space={space}
                  kindName={t(space.archived ? 'spaceKind.archived' : `spaceKind.${space.kind}`)}
                  activity={activityOf(space.lastActivity)}
                />
              </li>
            ))}
          </SpaceList>
        </ScrollArea>
      ) : (
        <div className={styles.noSpaces}>
          <p className={styles.empty}>{t('noSpaces')}</p>
          {student && (
            <Link href={`/${locale}/study`} className={`${quiet.link} ${styles.action}`}>
              <span>{t('seeCourses')}</span>
              <PubChevron />
            </Link>
          )}
        </div>
      )}
    </section>
  )
}
