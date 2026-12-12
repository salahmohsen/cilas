import { useTranslations } from 'next-intl'

import { QuietTag } from '@/portal/lists/status-tags'

import type { SessionRequestState } from './types'

export function RequestStateBadge({ state }: { state: SessionRequestState }): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox.sessions.state')
  return <QuietTag>{t(state)}</QuietTag>
}
