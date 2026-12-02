import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { PORTAL_PATH } from '@/lib/portal-path'

import type { AdminView } from '@/access'
import buttonStyles from '@/components/arc/button/button.module.css'
import type { Locale } from '@/i18n/routing'
import { calendarQuery } from '@/components/calendar/calendar-url'
import coverStyles from '@/components/cover.module.css'
import { cairoInstant, cairoNoon } from '@/lib/cairo-day'
import { localDigits } from '@/lib/digits'
import { focalPointStyle } from '@/lib/media-image'
import { BRIDGE_COVER } from '@/lib/paths'
import { SpaceCover } from '@/portal/nav/space-parts'
import { cairoFormat, meetingHeading } from './meeting-words'
import type { NextGroup, NextSession } from './next-session'
import type { HomeReach } from './reach'
import styles from './home.module.css'

const TITLE = { own: 'nextSession', cilas: 'nextInCilas' } as const satisfies Record<
  HomeReach,
  string
>

const BROWSE_SPACES = { href: `${PORTAL_PATH}/community`, label: 'browseSpaces' } as const

const MOST_ROWS = 3

const instantOf = ({ date, start }: NextSession) => (start ? cairoInstant(date, start) : null)

function Clock({
  session,
  locale,
  className,
}: {
  session: NextSession
  locale: Locale
  className: string
}) {
  const instant = instantOf(session)
  return (
    instant && (
      <time className={className} dateTime={instant}>
        {cairoFormat(locale, { timeStyle: 'short' }, new Date(instant))}
      </time>
    )
  )
}

function Day({ session, locale }: { session: NextSession; locale: Locale }) {
  const instant = instantOf(session)
  return (
    <time dateTime={session.date}>
      {cairoFormat(
        locale,
        { dateStyle: 'long' },
        instant ? new Date(instant) : cairoNoon(session.date),
      )}
    </time>
  )
}

function useHeading() {
  const t = useTranslations('Portal.home')
  return (session: NextSession) =>
    meetingHeading(session, (number) => t('sessionNumber', { number }))
}

/** One session: the whole tile opens it. */
function SoleSession({ session, locale }: { session: NextSession; locale: Locale }) {
  const title = useHeading()(session)
  const content = (
    <>
      <Clock session={session} locale={locale} className={styles.clock!} />{' '}
      <span className={styles.sessionTitle}>
        <bdi>{title}</bdi>
      </span>{' '}
      <span className={styles.sessionMeta}>
        {session.title !== title && (
          <span>
            <bdi>{session.title}</bdi>
          </span>
        )}{' '}
        <Day session={session} locale={locale} />
      </span>
    </>
  )
  return session.href ? (
    <Link href={session.href} className={styles.hero}>
      {content}
    </Link>
  ) : (
    <div className={styles.hero}>{content}</div>
  )
}

/** Sessions at the same time, one under the other. A start that they all share is said once, above them. */
function SessionsAtOnce({ group, locale }: { group: NextGroup; locale: Locale }) {
  const t = useTranslations('Portal.home')
  const heading = useHeading()
  const [first] = group
  const oneStart = group.every(({ start }) => start === first.start)
  const more = group.length - MOST_ROWS
  return (
    <div className={styles.hero}>
      <p className={styles.together}>
        {oneStart && <Clock session={first} locale={locale} className={styles.clock!} />}{' '}
        <span className={styles.sessionMeta}>
          <Day session={first} locale={locale} />
        </span>
      </p>
      <ul className={styles.nextRows}>
        {group.slice(0, MOST_ROWS).map((session) => {
          const title = heading(session)
          const content = (
            <>
              {!oneStart && (
                <>
                  <Clock session={session} locale={locale} className={styles.rowClock!} />{' '}
                </>
              )}
              <span className={styles.rowTitle}>
                <bdi>{title}</bdi>
              </span>{' '}
              {session.title !== title && (
                <span className={styles.sessionMeta}>
                  <bdi>{session.title}</bdi>
                </span>
              )}
            </>
          )
          return (
            <li key={session.key}>
              {session.href ? (
                <Link href={session.href} className={styles.nextRow}>
                  {content}
                </Link>
              ) : (
                <div className={styles.nextRow}>{content}</div>
              )}
            </li>
          )
        })}
      </ul>
      {more > 0 && (
        <Link
          href={`/${locale}${PORTAL_PATH}/calendar${calendarQuery('day', first.date)}`}
          className={styles.moreAtOnce}
        >
          {t('moreAtOnce', { count: more, shown: localDigits(more, locale) })}
        </Link>
      )}
    </div>
  )
}

const EMPTY_ACTIONS = {
  student: { href: '/study', label: 'seeCourses' },
  fellow: { href: `${PORTAL_PATH}/courses`, label: 'openCourses' },
  admin: { href: `${PORTAL_PATH}/calendar`, label: 'openCalendar' },
} as const

export function NextSessionCard({
  group,
  reach,
  view,
  browse,
  locale,
}: {
  group: NextGroup | null
  /** Names the tile: the reader's own next session, or the next one in CILAS. */
  reach: HomeReach
  view: AdminView | null
  /** The student can open a community: "Browse spaces" has a page to go to. */
  browse: boolean
  locale: Locale
}) {
  const t = useTranslations('Portal.home')
  const action = !view ? null : view === 'student' && browse ? BROWSE_SPACES : EMPTY_ACTIONS[view]
  const sole = group?.length === 1 ? group[0] : null
  return (
    <section aria-labelledby="home-next-session" className={`${styles.next} ${coverStyles.edge}`}>
      <SpaceCover
        src={sole?.cover?.url ?? BRIDGE_COVER}
        sizes="(min-width: 1240px) 640px, 100vw"
        className={`${styles.nextCover} ${coverStyles.picture}`}
        imageStyle={sole?.cover && focalPointStyle(sole.cover)}
      />
      <span className={styles.scrim} aria-hidden="true" />
      <h2 id="home-next-session" className={styles.chip}>
        {t(TITLE[reach])}
      </h2>
      {sole ? (
        <SoleSession session={sole} locale={locale} />
      ) : group ? (
        <SessionsAtOnce group={group} locale={locale} />
      ) : (
        <div className={styles.hero}>
          <p className={styles.sessionTitle}>{t('noSession')}</p>
          {action && (
            <Link
              href={`/${locale}${action.href}`}
              className={`${buttonStyles.button} ${buttonStyles.md} ${styles.onDark}`}
            >
              {t(action.label)}
            </Link>
          )}
        </div>
      )}
    </section>
  )
}
