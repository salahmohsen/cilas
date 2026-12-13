import config from '@payload-config'
import { getTranslations } from 'next-intl/server'
import { getPayload, type Payload } from 'payload'
import { Suspense } from 'react'

import { adminViewOf } from '@/access'
import { getCachedCalendarItems } from '@/api/calendar.api'
import type { Locale } from '@/i18n/routing'
import { cairoDay } from '@/lib/cairo-day'
import { spacesOff } from '@/lib/spaces'
import { mySpaces } from '@/lib/spaces-data'
import type { User } from '@/payload-types'
import { PortalHomeHeader } from '@/portal/lists/page-header'
import { spaceLinks } from '@/portal/nav/space-links'
import { latestRows } from '@/portal/needs/latest'
import { needs } from '@/portal/needs/needs'
import { RefreshOnWork } from '@/portal/needs/refresh-on-work'

import { CardBoundary, HomeBoard } from './card-boundary'
import { ConnectedSpacePanels } from './connected-space-panels'
import { Greeting } from './greeting'
import { GreetingBoundary } from './greeting-boundary'
import { GreetingHeading } from './greeting-heading'
import { LatestCard } from './latest-card'
import { mastheadDate } from './meeting-words'
import { NeedsCard } from './needs-card'
import { nextSession, roomsOf } from './next-session'
import { NextSessionCard } from './next-session-card'
import { courseMarkOf } from './reach'
import { homeCourseScope, homeMeetings } from './scope'
import { spaceMenuFacts } from './space-menu-facts'
import { SpacesCard } from './spaces-card'
import { weekAgenda } from './week'
import { WeekCard } from './week-card'

type ReaderProps = { user: User; locale: Locale }
type CardProps = ReaderProps & { payload: Payload }

async function NeedsYou({ user, locale }: ReaderProps) {
  return <NeedsCard result={await needs(user, locale)} />
}

async function Next({ payload, user, locale }: CardProps) {
  const [group, { reach }] = await Promise.all([
    nextSession(payload, user, locale),
    homeCourseScope(payload, user),
  ])
  const browse = !group && (await canBrowseSpaces(payload, user, locale))
  return (
    <NextSessionCard
      group={group}
      reach={reach}
      view={adminViewOf(user)}
      browse={browse}
      locale={locale}
    />
  )
}

/** "Browse spaces" opens the community page, which is a 404 for a reader with no readable community. */
async function canBrowseSpaces(payload: Payload, user: User, locale: Locale) {
  if (await spacesOff(payload)) return false
  return Boolean((await roomsOf(payload, user, locale))?.communities.length)
}

async function YourSpaces({ payload, user, locale }: CardProps) {
  if (await spacesOff(payload)) return null
  const [spaces, words] = await Promise.all([
    mySpaces(payload, user, locale),
    getTranslations('Spaces'),
  ])
  const menus = await spaceMenuFacts(payload, user, spaces, locale)
  const summaries = new Map(
    [...spaces.communities, ...spaces.cohorts, ...spaces.courses].map((row) => [row.space.id, row]),
  )
  const cards = spaceLinks(spaces, words('community')).map((link) => {
    const { space, lastActivity } = summaries.get(link.id)!
    return { ...link, kind: space.kind, lastActivity, menu: menus.get(link.id)! }
  })
  return (
    <ConnectedSpacePanels>
      <SpacesCard spaces={cards} student={adminViewOf(user) === 'student'} locale={locale} />
    </ConnectedSpacePanels>
  )
}

async function Latest({ payload, user }: Pick<CardProps, 'payload' | 'user'>) {
  const { rows } = await latestRows(payload, user, 5)
  return <LatestCard rows={rows} />
}

/** The week around `now`, the instant the masthead's date shows, so the two never name different days. */
async function ThisWeek({ payload, user, locale, now }: CardProps & { now: Date }) {
  const today = cairoDay(now)!
  const [scope, meetings, publicList, rooms] = await Promise.all([
    homeCourseScope(payload, user),
    homeMeetings(payload, user, locale),
    getCachedCalendarItems(locale),
    roomsOf(payload, user, locale),
  ])
  return (
    <WeekCard
      week={weekAgenda(meetings, publicList, today)}
      today={today}
      markOf={courseMarkOf(scope)}
      rooms={rooms}
      locale={locale}
    />
  )
}

export async function HomePage({ user, locale }: ReaderProps) {
  const [payload, t] = await Promise.all([getPayload({ config }), getTranslations('Portal.home')])
  const props = { payload, user, locale }
  const now = new Date()
  const eyebrow = mastheadDate(locale, now, t('cairo'))
  return (
    <HomeBoard
      view={adminViewOf(user)}
      header={
        <PortalHomeHeader
          eyebrow={eyebrow}
          heading={
            <GreetingBoundary>
              <Suspense fallback={<GreetingHeading greeting={t('greeting')} />}>
                <Greeting {...props} />
              </Suspense>
            </GreetingBoundary>
          }
        />
      }
    >
      <RefreshOnWork />
      <CardBoundary slot="needs">
        <NeedsYou user={user} locale={locale} />
      </CardBoundary>
      <CardBoundary slot="next">
        <Next {...props} />
      </CardBoundary>
      <CardBoundary slot="spaces">
        <YourSpaces {...props} />
      </CardBoundary>
      <CardBoundary slot="latest">
        <Latest payload={payload} user={user} />
      </CardBoundary>
      <CardBoundary slot="week">
        <ThisWeek {...props} now={now} />
      </CardBoundary>
    </HomeBoard>
  )
}
