/** Where the account page lives, and its groups in tab order. Callers add the locale. */
import { PORTAL_PATH } from '@/lib/portal-path'
export const ACCOUNT_PATH = `${PORTAL_PATH}/account`

export const ACCOUNT_GROUPS = ['profile', 'sign-in', 'notifications'] as const

export type AccountGroup = (typeof ACCOUNT_GROUPS)[number]
