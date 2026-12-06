import { useTranslations } from 'next-intl'

import { Badge, type BadgeTone } from '@/components/arc/badge/badge'

import type { SessionRequestState } from './types'

const TONES: Record<SessionRequestState, BadgeTone> = {
  waiting: 'warning',
  approved: 'success',
  declined: 'neutral',
  withdrawn: 'neutral',
}

export function RequestStateBadge({ state }: { state: SessionRequestState }): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox.sessions.state')
  return (
    <Badge tone={TONES[state]} size="sm">
      {t(state)}
    </Badge>
  )
}
