import { PORTAL_PATH } from '@/lib/portal-path'

import type { AdminLanguage } from './arc-admin-view'

/** The query a stored admin link may carry over to the portal page: ids only. */
const KEPT = ['course', 'programme', 'application'] as const

/** The portal Applicants page in the admin's language, with the ids the admin address named. */
export const portalApplicantsHref = (
  language: AdminLanguage,
  searchParams: Readonly<Record<string, unknown>> = {},
): string => {
  const query = new URLSearchParams()
  for (const name of KEPT) {
    const value = searchParams[name]
    if (typeof value === 'string' && /^\d+$/.test(value)) query.set(name, value)
  }
  const search = query.toString()
  return `/${language}${PORTAL_PATH}/applicants${search ? `?${search}` : ''}`
}
