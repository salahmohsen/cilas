import Image from 'next/image'
import Link from 'next/link'
import { useTranslations } from 'next-intl'

import coverStyles from '@/components/cover.module.css'
import type { Locale } from '@/i18n/routing'
import { cairoNoon, CAIRO } from '@/lib/cairo-day'
import { localDigits } from '@/lib/digits'
import { focalPointStyle } from '@/lib/media-image'
import { BRIDGE_COVER } from '@/lib/paths'
import type { MeetingGroup } from '@/portal/home/upcoming'

import styles from './shell.module.css'

/** The sidebar's Next session card on its first meeting, with a count of the others at the same time. */
export function SidebarNextCard({
  group,
  href,
  empty,
  locale,
}: {
  group: MeetingGroup | null
  href: string
  /** The reader's one next step when no session is ahead. */
  empty: string
  locale: Locale
}) {
  const t = useTranslations('Portal.nextSession')
  const next = group?.[0]
  const others = group ? group.length - 1 : 0
  const weekday =
    next &&
    new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: CAIRO }).format(
      cairoNoon(next.date),
    )
  return (
    <Link href={href} className={`${styles.nextCard} ${coverStyles.edge}`} data-sidebar-next>
      <span className={`${styles.nextCover} ${coverStyles.picture}`} aria-hidden="true">
        <Image
          src={next?.cover?.url ?? BRIDGE_COVER}
          alt=""
          fill
          sizes="232px"
          style={next?.cover && focalPointStyle(next.cover)}
        />
        <span className={styles.nextShade} />
      </span>
      {next ? (
        <span className={styles.nextCopy}>
          <small>
            {t('next')} ·{' '}
            <time dateTime={next.start ? `${next.date}T${next.start}` : next.date}>
              {next.start ? `${weekday} ${localDigits(next.start, locale)}` : weekday}
            </time>
          </small>
          <bdi className={styles.nextTitle}>{next.sessionTitle ?? next.title}</bdi>
          {others > 0 && (
            <small className={styles.nextAlso}>
              {t('sameTime', { count: others, shown: localDigits(others, locale) })}
            </small>
          )}
        </span>
      ) : (
        <span className={styles.nextCopy}>
          <small>{t('empty')}</small>
          <span>{empty}</span>
        </span>
      )}
    </Link>
  )
}
