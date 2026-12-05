import { ChevronDown } from 'lucide-react'
import { useFormatter, useTranslations } from 'next-intl'

import type { Locale } from '@/i18n/routing'
import { numberingSystemOf } from '@/lib/digits'
import type { ReviewState } from '@/lib/review'
import type { ReviewHistoryRow } from '@/lib/review-history'

import styles from './review.module.css'

/** The word each review state wears in the portal: the status badge words. */
const STATE_WORD = {
  draft: 'status.draft',
  submitted: 'status.submitted',
  changes_requested: 'status.changesRequested',
  approved: 'status.published',
  rejected: 'status.declined',
} as const satisfies Record<ReviewState, string>

/**
 * A document's review moves, oldest first, in a disclosure. An admin gets it
 * open (`open`); an owner finds it closed under its count.
 */
export function ReviewHistory({
  rows,
  open,
  locale,
}: {
  rows: readonly ReviewHistoryRow[]
  open: boolean
  locale: Locale
}): React.JSX.Element {
  const t = useTranslations('Portal')
  return (
    <details open={open} className={styles.history} data-review-history>
      <summary className={styles.summary}>
        <ChevronDown className={styles.chevron} width={16} height={16} aria-hidden="true" />
        {t('history.summary', { n: rows.length })}
      </summary>
      <ReviewMoves rows={rows} locale={locale} />
    </details>
  )
}

/** The review moves themselves, oldest first, or the line that says there are none. */
export function ReviewMoves({
  rows,
  locale,
}: {
  rows: readonly ReviewHistoryRow[]
  locale: Locale
}): React.JSX.Element {
  const t = useTranslations('Portal')
  const format = useFormatter()
  const when = (at: string) =>
    format.dateTime(new Date(at), {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      numberingSystem: numberingSystemOf(locale),
    })
  if (rows.length === 0) return <p className={styles.empty}>{t('history.empty')}</p>
  return (
    <ol className={styles.moves} aria-label={t('history.label')}>
      {rows.map((row, index) => (
        <li key={index} className={styles.move}>
          <time dateTime={row.at} className={styles.when}>
            {when(row.at)}
          </time>
          <p className={styles.what}>
            {t(
              row.to === 'submitted' && row.request === 'removal'
                ? 'history.moveRemoval'
                : 'history.move',
              {
                actor: row.actorName ?? t('history.unknownActor'),
                from: t(STATE_WORD[row.from]),
                to: t(STATE_WORD[row.to]),
              },
            )}
          </p>
          {row.note && (
            <p className={styles.moveNote} dir="auto">
              {row.note}
            </p>
          )}
        </li>
      ))}
    </ol>
  )
}
