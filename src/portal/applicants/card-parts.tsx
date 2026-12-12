/** The small parts a card and the detail panel both draw. */
import { CircleCheck, CircleMinus, Clock3, GraduationCap } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'

import type { BadgeTone } from '@/components/arc/badge/badge'
import type { ChoiceDecision } from '@/forms/application-status'
import { formatAmount } from '@/lib/pricing'
import { QuietTag } from '@/portal/lists/status-tags'
import { useSecondsLeft } from '@/portal/pending/seconds-left'

import styles from './applicants.module.css'
import { amountOf, needsReduction, type Choice, type Waiting } from './model'

const STATUS = {
  pending: { tone: 'warning', Icon: Clock3 },
  accepted: { tone: 'success', Icon: CircleCheck },
  rejected: { tone: 'neutral', Icon: CircleMinus },
} as const satisfies Record<ChoiceDecision, { tone: BadgeTone; Icon: typeof Clock3 }>

export function StatusBadge({ decision }: { decision: ChoiceDecision }): React.JSX.Element {
  const t = useTranslations('Portal.applicants.lane')
  const { tone, Icon } = STATUS[decision]
  return (
    <QuietTag tone={tone} icon={<Icon size={12} strokeWidth={2} aria-hidden="true" />}>
      {t(decision)}
    </QuietTag>
  )
}

/** Marks a card that is about a programme and not one of its courses. */
export function ProgrammeBadge(): React.JSX.Element {
  const t = useTranslations('Portal.applicants.card')
  return (
    <QuietTag tone="neutral" icon={<GraduationCap size={12} strokeWidth={2} aria-hidden="true" />}>
      {t('programme')}
    </QuietTag>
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
    <span className={styles.amount} data-reduced={reduced || undefined} data-contribution>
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
  const seconds = useSecondsLeft(itemKey, waiting.state)
  return (
    <span className={styles.line} data-pending-line>
      {waiting.state === 'pending'
        ? t(waiting.to, { n: seconds })
        : waiting.state === 'paused'
          ? t('paused')
          : waiting.state === 'failed'
            ? t('failed')
            : t('saving')}
    </span>
  )
}
