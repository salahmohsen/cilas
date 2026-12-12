import config from '@payload-config'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { getPayload } from 'payload'
import { PORTAL_PATH } from '@/lib/portal-path'

import { adminViewOf } from '@/access'
import { localeOf } from '@/i18n/routing'
import { currentReader } from '@/lib/reader'
import { foldCookie } from '@/portal/nav/fold'
import { mySpaces } from '@/lib/spaces-data'
import { portalNav } from '@/portal/nav/portal-nav'
import { PortalShell } from '@/portal/nav/portal-shell'
import { SidebarNextSession } from '@/portal/nav/sidebar-next-session'
import { spaceLinks } from '@/portal/nav/space-links'
import { applicantsTarget, SIGN_IN_TARGET_HEADER } from '@/portal/applicants/sign-in-target'

export const metadata: Metadata = { robots: { index: false } }

type Props = { children: React.ReactNode; params: Promise<{ locale: string }> }

const NO_SPACES = { communities: [], cohorts: [], courses: [] }

/** The address the proxy kept for this request, checked again, else the portal's home. */
const afterSignIn = async (locale: string) => {
  const asked = (await headers()).get(SIGN_IN_TARGET_HEADER)
  const url = asked ? new URL(asked, 'http://site') : null
  return (url && applicantsTarget(url.pathname, url.searchParams)) ?? `/${locale}${PORTAL_PATH}`
}

/**
 * Signed-in area: a signed-out reader goes to login, then back to the portal's home, or to
 * the applicant a shared link names.
 */
export default async function SpacesLayout({ children, params }: Props) {
  const { locale } = await params
  const user = await currentReader()
  if (!user) redirect(`/${locale}/login?next=${encodeURIComponent(await afterSignIn(locale))}`)
  const payload = await getPayload({ config })
  const [t, jar, spaces] = await Promise.all([
    getTranslations('Spaces'),
    cookies(),
    // The nav still renders without its spaces (spec, Navigation, Errors).
    mySpaces(payload, user, locale).catch((err: unknown) => {
      payload.logger.error({ err }, 'portal nav: the spaces list did not load')
      return NO_SPACES
    }),
  ])
  return (
    <PortalShell
      nav={portalNav(user)}
      view={adminViewOf(user)}
      spaces={spaceLinks(spaces, t('community'))}
      folded={jar.has(foldCookie(user.id))}
      accountId={user.id}
      nextSession={
        <SidebarNextSession
          payload={payload}
          user={user}
          locale={localeOf(locale)}
          courses={spaces.courses}
        />
      }
    >
      {children}
    </PortalShell>
  )
}
