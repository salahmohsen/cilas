import { useTranslations } from 'next-intl'

import type { AdminView } from '@/access'

/**
 * What each area holds for the reader's role, in a few words. An account with
 * no admin view reads the student's words and has no Dashboard.
 */
export function useWorkspaceHints(view: AdminView | null) {
  const t = useTranslations('Portal.workspace')
  const role: AdminView = view ?? 'student'
  return {
    portal: t(`portalHint.${role}`),
    site: t(`siteHint.${role}`),
    dashboard: view === null ? null : t(`dashboardHint.${view}`),
  }
}
