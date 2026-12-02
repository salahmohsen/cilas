'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'

import { Combobox } from '@/components/arc/combobox/combobox'
import { ResponsiveDialog } from '@/components/responsive-dialog'

import type { Candidate } from './thread-writes'
import type { CandidateTarget } from './use-reviewer-moves'
import { useSheetLabels } from './use-sheet-labels'
import styles from './details.module.css'

/** The wait after the last key before the search runs. */
const SEARCH_DELAY_MS = 250

type Search = { query: string; state: 'idle' | 'loading' | 'done' | 'failed'; found: Candidate[] }

/**
 * Finds an active account by name or email and makes it a reviewer of the
 * item: a dialog, a bottom sheet on a phone. The search asks the server for at
 * most 20 accounts; whoever reads the thread already is not among them.
 */
export function AssignReviewerModal({
  open,
  title,
  target,
  search,
  onAssign,
  onOpenChange,
}: {
  open: boolean
  /** The item the reviewer is for. */
  title: string
  target: CandidateTarget
  search: (target: CandidateTarget, query: string, signal: AbortSignal) => Promise<Candidate[]>
  /** Assigns the account. A rejection keeps the dialog open with an error. */
  onAssign: (account: number) => Promise<void>
  onOpenChange: (open: boolean) => void
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox.reviewers')
  const sheetLabels = useSheetLabels()
  const [query, setQuery] = useState('')
  const [result, setResult] = useState<Search>({ query: '', state: 'idle', found: [] })
  const [assigning, setAssigning] = useState(false)
  const [failed, setFailed] = useState(false)

  const { collection, documentId } = target
  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      setResult((last) => ({ ...last, state: 'loading' }))
      search({ collection, documentId }, query.trim(), controller.signal).then(
        (found) => setResult({ query, state: 'done', found }),
        () => !controller.signal.aborted && setResult({ query, state: 'failed', found: [] }),
      )
    }, SEARCH_DELAY_MS)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [open, query, search, collection, documentId])

  const pick = async (value: string) => {
    if (!value || assigning) return
    setAssigning(true)
    setFailed(false)
    try {
      await onAssign(Number(value))
      onOpenChange(false)
    } catch {
      setFailed(true)
    } finally {
      setAssigning(false)
    }
  }

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('assignTitle')}
      description={t('assignDescription', { title })}
      closeLabel={t('close')}
      sheetLabels={sheetLabels}
    >
      <div className={styles.noteForm}>
        <Combobox
          label={t('searchLabel')}
          placeholder={t('searchPlaceholder')}
          description={t('searchHint')}
          emptyMessage={t(
            result.state === 'loading'
              ? 'searching'
              : result.state === 'failed'
                ? 'searchFailed'
                : 'noMatch',
          )}
          autoFocus
          disabled={assigning}
          value=""
          // The server already matched these to the query: keep each through the local filter.
          options={result.found.map((candidate) => ({
            value: String(candidate.id),
            label: candidate.name ? `${candidate.name} · ${candidate.email}` : candidate.email,
            keywords: [result.query],
          }))}
          onInput={(event) => setQuery(event.currentTarget.value)}
          onValueChange={(value) => void pick(value)}
        />
        <p className={styles.line} role="status">
          {assigning ? t('assigning') : ''}
        </p>
        {failed && (
          <p className={`${styles.line} ${styles.error}`} role="alert">
            {t('assignFailed')}
          </p>
        )}
      </div>
    </ResponsiveDialog>
  )
}
