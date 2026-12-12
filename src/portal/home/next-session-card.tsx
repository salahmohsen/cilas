import { useTranslations } from 'next-intl'
import Link from 'next/link'

import type { AdminView } from '@/access'
import { calendarQuery } from '@/components/calendar/calendar-url'
import { PubChevron } from '@/components/pub-chevron'
import type { Locale } from '@/i18n/routing'
import { cairoInstant, cairoNoon } from '@/lib/cairo-day'
import { localDigits } from '@/lib/digits'
import { focalPointStyle } from '@/lib/media-image'
import { BRIDGE_COVER } from '@/lib/paths'
import { PORTAL_PATH } from '@/lib/portal-path'
import { SpaceCover } from '@/portal/nav/space-parts'

import quiet from '@/portal/theme/quiet-link.module.css'

import styles from './home.module.css'
import { cairoFormat, meetingHeading } from './meeting-words'
import type { NextGroup, NextSession } from './next-session'
import type { HomeReach } from './reach'
import type { SessionLink } from './session-link'

const TITLE = { own: 'nextSession', cilas: 'nextInCilas' } as const satisfies Record<
  HomeReach,
  string
>

const BROWSE_SPACES = { href: `${PORTAL_PATH}/community`, label: 'browseSpaces' } as const

/** Parts drawn side by side or stacked; any others are a link to the day. */
const MOST_PARTS = 3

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

/** The words of a session's link, by where it opens. */
const CUE = {
  room: 'openSpace',
  course: 'viewCourse',
  event: 'viewEvent',
} as const satisfies Record<SessionLink['opens'], string>

/** One session: its time and title beside its cover; the whole part opens it. */
function SingleSession({ session, locale }: { session: NextSession; locale: Locale }) {
  const t = useTranslations('Portal.home')
  const title = useHeading()(session)
  const content = (
    <>
      <span className={styles.nextBody}>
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
        {session.link && (
          <span className={styles.nextCue}>
            <span>{t(CUE[session.link.opens])}</span>
            <PubChevron />
          </span>
        )}
      </span>
      <SpaceCover
        src={session.cover?.url ?? BRIDGE_COVER}
        sizes="(min-width: 1240px) 260px, 100vw"
        className={styles.nextMedia!}
        imageStyle={session.cover && focalPointStyle(session.cover)}
      />
    </>
  )
  return session.link ? (
    <Link href={session.link.href} className={`${styles.nextSingle} ${styles.nextSingleLink}`}>
      {content}
    </Link>
  ) : (
    <div className={styles.nextSingle}>{content}</div>
  )
}

/** One of two or three sessions at once: its cover above its time and title. */
function SessionPart({ session, locale }: { session: NextSession; locale: Locale }) {
  const title = useHeading()(session)
  const content = (
    <>
      <SpaceCover
        src={session.cover?.url ?? BRIDGE_COVER}
        sizes="(min-width: 1240px) 260px, 100vw"
        className={styles.nextPartMedia!}
        imageStyle={session.cover && focalPointStyle(session.cover)}
      />
      <span className={styles.nextPartBody}>
        <Clock session={session} locale={locale} className={styles.partClock!} />{' '}
        <span className={styles.partTitle}>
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
      </span>
    </>
  )
  return session.link ? (
    <Link href={session.link.href} className={`${styles.nextPart} ${styles.nextPartLink}`}>
      {content}
    </Link>
  ) : (
    <div className={styles.nextPart}>{content}</div>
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
  /** Names the band: the reader's own next session, or the next one in CILAS. */
  reach: HomeReach
  view: AdminView | null
  /** The student can open a community: "Browse spaces" has a page to go to. */
  browse: boolean
  locale: Locale
}) {
  const t = useTranslations('Portal.home')
  const action = !view ? null : view === 'student' && browse ? BROWSE_SPACES : EMPTY_ACTIONS[view]
  // Only sessions that start with the first one are parts; an overlap that starts later is part of "more".
  const parts = group?.filter(({ start }) => start === group[0].start).slice(0, MOST_PARTS) ?? [
    null,
  ]
  const more = (group?.length ?? 0) - (group ? parts.length : 0)
  return (
    <section
      aria-labelledby="home-next-session"
      className={`${styles.section} ${styles.nextTiles}`}
    >
      <div className={styles.headRow}>
        <h2 id="home-next-session" className={styles.heading}>
          {t(TITLE[reach])}
        </h2>
        {group && more > 0 && (
          <Link
            href={`/${locale}${PORTAL_PATH}/calendar${calendarQuery('day', group[0].date)}`}
            className={quiet.link}
          >
            <span>{t('moreAtOnce', { count: more, shown: localDigits(more, locale) })}</span>
            <PubChevron />
          </Link>
        )}
      </div>
      <div className={styles.nextParts} data-parts={parts.length}>
        {parts.length === 1 ? (
          parts[0] ? (
            <SingleSession session={parts[0]} locale={locale} />
          ) : (
            <div className={styles.nextEmpty}>
              <SpaceCover
                src={BRIDGE_COVER}
                sizes="(min-width: 1240px) 200px, 100vw"
                className={styles.nextEmptyMedia!}
              />
              <div className={styles.nextEmptyBody}>
                <p className={styles.emptyTitle}>{t('noSession')}</p>
                {action && (
                  <Link href={`/${locale}${action.href}`} className={styles.primaryAction}>
                    <span>{t(action.label)}</span>
                    <PubChevron />
                  </Link>
                )}
              </div>
            </div>
          )
        ) : (
          parts.map((session) =>
            session ? <SessionPart key={session.key} session={session} locale={locale} /> : null,
          )
        )}
      </div>
    </section>
  )
}
