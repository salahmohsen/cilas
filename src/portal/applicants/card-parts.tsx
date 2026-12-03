/** The small parts a card and the detail panel both draw. */
import { useLocale, useTranslations } from 'next-intl'

import { Badge, type BadgeTone } from '@/components/arc/badge/badge'
import type { ChoiceDecision } from '@/forms/application-status'
import { formatAmount } from '@/lib/pricing'
import { useSecondsLeft } from '@/portal/pending/seconds-left'

import styles from './applicants.module.css'
import { amountOf, needsReduction, type Choice, type Waiting } from './model'

const TONES = {
  pending: 'neutral',
  accepted: 'success',
  rejected: 'danger',
} as const satisfies Record<ChoiceDecision, BadgeTone>

export function StatusBadge({ decision }: { decision: ChoiceDecision }): React.JSX.Element {
  const t = useTranslations('Portal.applicants.lane')
  return (
    <Badge tone={TONES[decision]} size="sm">
      {t(decision)}
    </Badge>
  )
}

/** What the applicant will contribute. Admins and Fellows both see it (spec D12). */
export function Contribution({ choice }: { choice: Choice }): React.JSX.Element | null {
  const t = useTranslations('Portal.applicants.card')
  const locale = useLocale()
  const amount = amountOf(choice)
  if (amount === null) return null
  const money = formatAmount(amount, locale)
  const reduced = needsReduction(choice)
  return (
    <span className={reduced ? styles.reduced : styles.money} data-contribution>
      {reduced ? t('feeReduction', { amount: money }) : money}
    </span>
  )
}

/** "Accepting. Email in 5 s", or why the countdown stands still. */
export function PendingText({
  itemKey,
  waiting,
}: {
  itemKey: string
  waiting: Waiting
}): React.JSX.Element {
  const t = useTranslations('Portal.applicants.line')
  const tPending = useTranslations('Portal.pending')
  const seconds = useSecondsLeft(itemKey, waiting.state)
  return (
    <span className={styles.line} data-pending-line>
      {waiting.state === 'pending'
        ? t(waiting.to, { n: seconds })
        : waiting.state === 'paused'
          ? t('paused')
          : waiting.state === 'failed'
            ? tPending('notSaved')
            : t('saving')}
    </span>
  )
}
