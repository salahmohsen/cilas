import { adminViewOf, type AdminView } from '@/access'
import { PORTAL_PATH } from '@/lib/portal-path'
import { INBOX_PATH } from '@/lib/reviewed-collections'

export type PortalNavGroup = 'top' | 'myWork' | 'teaching' | 'admin'
export type PortalNavIcon =
  | 'home'
  | 'inbox'
  | 'calendar'
  | 'profile'
  | 'articles'
  | 'courses'
  | 'applicants'

/** One entry of the portal nav. A count comes from `COUNT_OF` (`nav-counts.tsx`), never from the item. `href` has no locale. */
export type PortalNavItem = {
  key: 'home' | 'inbox' | 'calendar' | 'articles' | 'courses' | 'applicants'
  labelKey: `nav.${string}`
  group: PortalNavGroup
  href: string
  icon: PortalNavIcon
}

const HOME: PortalNavItem = {
  key: 'home',
  labelKey: 'nav.home',
  group: 'top',
  href: PORTAL_PATH,
  icon: 'home',
}

const INBOX: PortalNavItem = {
  key: 'inbox',
  labelKey: 'nav.inbox',
  group: 'top',
  href: INBOX_PATH,
  icon: 'inbox',
}

const CALENDAR: PortalNavItem = {
  key: 'calendar',
  labelKey: 'nav.calendar',
  group: 'top',
  href: `${PORTAL_PATH}/calendar`,
  icon: 'calendar',
}

const listItem = (
  key: 'articles' | 'courses' | 'applicants',
  group: PortalNavGroup,
): PortalNavItem => ({
  key,
  labelKey: `nav.${key}`,
  group,
  href: `${PORTAL_PATH}/${key}`,
  icon: key,
})

/** The items after Home, Inbox and Calendar, per admin view (`adminViewOf`). An account with no view gets Home only. */
const ITEMS_BY_VIEW: Record<AdminView, PortalNavItem[]> = {
  student: [listItem('articles', 'myWork')],
  fellow: [
    listItem('articles', 'myWork'),
    listItem('courses', 'myWork'),
    listItem('applicants', 'teaching'),
  ],
  admin: [
    listItem('articles', 'admin'),
    listItem('courses', 'admin'),
    listItem('applicants', 'admin'),
  ],
}

/** What the account can open from the portal nav. Later phases add items here only. */
export const portalNav = (user: Parameters<typeof adminViewOf>[0]): PortalNavItem[] => {
  const view = adminViewOf(user)
  return [HOME, INBOX, CALENDAR, ...(view ? ITEMS_BY_VIEW[view] : [])]
}
