import { getTranslations } from 'next-intl/server'
import type { Payload } from 'payload'
import { PORTAL_PATH } from '@/lib/portal-path'

import { adminViewOf, type AdminView } from '@/access'
import type { Locale } from '@/i18n/routing'
import { parentRef } from '@/lib/space-ref'
import type { SpaceSummary } from '@/lib/spaces-data'
import type { User } from '@/payload-types'
import { homeMeetings } from '@/portal/home/scope'
import { upcomingGroup } from '@/portal/home/upcoming'

import { SidebarNextCard } from './sidebar-next-card'

const CALENDAR = `${PORTAL_PATH}/calendar`

const EMPTY_DESTINATION = {
  admin: CALENDAR,
  fellow: `${PORTAL_PATH}/courses`,
  student: PORTAL_PATH,
} satisfies Record<AdminView, string>

export async function SidebarNextSession({
  payload,
  user,
  locale,
  courses,
}: {
  payload: Payload
  user: User
  locale: Locale
  courses: SpaceSummary[]
}) {
  const [t, meetings] = await Promise.all([
    getTranslations('Portal.nextSession'),
    homeMeetings(payload, user, locale).catch((err: unknown) => {
      payload.logger.error({ err }, 'portal sidebar: next session did not load')
      return null
    }),
  ])
  if (!meetings) return null

  const group = upcomingGroup(meetings, new Date(), locale)
  const view = adminViewOf(user) ?? 'student'
  const next = group?.[0]
  const href = !next
    ? `/${locale}${EMPTY_DESTINATION[view]}`
    : (courses.find(({ space }) => parentRef(space)?.id === next.courseId)?.href ??
      `/${locale}${next.href ?? CALENDAR}`)
  return <SidebarNextCard group={group} href={href} empty={t(view)} locale={locale} />
}
