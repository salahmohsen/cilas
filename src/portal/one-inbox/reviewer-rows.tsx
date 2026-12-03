'use client'

import { UserMinus } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'

import { Badge, type BadgeTone } from '@/components/arc/badge/badge'
import { Button } from '@/components/arc/button/button'

import { PersonRow } from './person-row'
import { approvesNewest } from './thread-model'
import type { ItemReviewer, ItemThread } from './types'
import { useConfirmEscape } from './use-confirm-escape'
import styles from './reviewer-rows.module.css'

/** Where a reviewer is: waiting, approved the newest send, or approved an older one. */
const stateOf = (reviewer: ItemReviewer, thread: ItemThread) =>
  reviewer.approvedVersion === null
    ? 'waiting'
    : approvesNewest({ version: reviewer.approvedVersion }, thread.events)
      ? 'approved'
      : 'approvedOlder'

/** The tone of each review status. */
const TONES = {
  approved: 'success',
  approvedOlder: 'warning',
  waiting: 'neutral',
} as const satisfies Record<ReturnType<typeof stateOf>, BadgeTone>

/** Where the reviewer's review stands, beside their role. */
export function ReviewStatus({ reviewer, thread }: { reviewer: ItemReviewer; thread: ItemThread }) {
  const t = useTranslations('Portal.oneInbox.reviewers')
  const state = stateOf(reviewer, thread)
  return (
    <Badge tone={TONES[state]} size="sm">
      {t(state, { version: reviewer.approvedVersion ?? 0 })}
    </Badge>
  )
}

/** The account whose row takes focus when `account` leaves: the next one, else the one before. */
const neighbourOf = (reviewers: ItemReviewer[], account: number) => {
  const accounts = reviewers.flatMap((reviewer) => reviewer.account ?? [])
  const at = accounts.indexOf(account)
  return accounts[at + 1] ?? accounts[at - 1] ?? null
}

/**
 * The assigned reviewers, each with where their review stands and their role. A
 * viewer who may assign removes one in two presses, in the row itself, one row
 * at a time.
 */
export function ReviewerRows({
  thread,
  shown = thread.reviewers,
  onUnassign,
  onRemoved,
  onEmptyFocus,
}: {
  thread: ItemThread
  /** The reviewers to list, when the caller filters them. */
  shown?: ItemReviewer[]
  /** Removes the account. A rejection keeps the row, with an error. */
  onUnassign: (account: number) => Promise<void>
  /** A removal went through. */
  onRemoved: (name: string) => void
  /** The last row left: move focus to what stays. */
  onEmptyFocus: () => void
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox.reviewers')
  const [confirmingId, setConfirmingId] = useState<number | null>(null)
  const [removing, setRemoving] = useState(false)
  const [failed, setFailed] = useState(false)
  /** A removal the server took. The row stays until the page has read it again. */
  const [leaving, setLeaving] = useState<{ account: number; next: number | null } | null>(null)
  const strip = useRef<HTMLDivElement>(null)
  const cancelButton = useRef<HTMLButtonElement>(null)
  const removeButtons = useRef(new Map<number, HTMLButtonElement>())
  /** The row whose remove button takes focus after the next render. */
  const focusNext = useRef<number | null>(null)

  const close = () => {
    focusNext.current = confirmingId
    setConfirmingId(null)
    setFailed(false)
  }
  useConfirmEscape(confirmingId !== null, strip, () => !removing && close())

  useEffect(() => {
    if (confirmingId !== null) cancelButton.current?.focus()
  }, [confirmingId])

  useEffect(() => {
    if (focusNext.current === null) return
    removeButtons.current.get(focusNext.current)?.focus()
    focusNext.current = null
  })

  const gone = leaving && !thread.reviewers.some(({ account }) => account === leaving.account)
  useEffect(() => {
    if (!leaving || !gone) return
    const target = leaving.next === null ? undefined : removeButtons.current.get(leaving.next)
    if (target) target.focus()
    else onEmptyFocus()
    setLeaving(null)
    setConfirmingId((id) => (id === leaving.account ? null : id))
    setRemoving(false)
  }, [leaving, gone, onEmptyFocus])

  const remove = async (account: number, name: string) => {
    if (removing) return
    setRemoving(true)
    setFailed(false)
    const next = neighbourOf(shown, account)
    try {
      await onUnassign(account)
      onRemoved(name)
      setLeaving({ account, next })
    } catch {
      setFailed(true)
      setRemoving(false)
    }
  }

  return (
    <div className={styles.root}>
      {thread.reviewers.length === 0 ? (
        <p className={styles.note}>{t('none')}</p>
      ) : (
        <ul className={styles.list}>
          {shown.map((reviewer) => {
            const { account, name } = reviewer
            return (
              <li key={`${name}:${reviewer.assignedAt}`}>
                {account !== null && confirmingId === account ? (
                  <div
                    ref={strip}
                    className={styles.confirm}
                    role="group"
                    aria-label={t('confirm.title', { name })}
                  >
                    <p className={styles.confirmText}>
                      <strong>{t.rich('confirm.question', { name, bdi: Bdi })}</strong>
                      <span>{t('confirm.consequence')}</span>
                    </p>
                    <span className={styles.confirmActions}>
                      <Button
                        ref={cancelButton}
                        type="button"
                        variant="secondary"
                        size="sm"
                        aria-disabled={removing || undefined}
                        onClick={() => !removing && close()}
                      >
                        {t('confirm.cancel')}
                      </Button>
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        loading={removing}
                        onClick={() => void remove(account, name)}
                      >
                        {t('confirm.remove')}
                      </Button>
                    </span>
                  </div>
                ) : (
                  <PersonRow
                    member={reviewer}
                    status={<ReviewStatus reviewer={reviewer} thread={thread} />}
                    action={
                      thread.decision.canAssignReviewers &&
                      account !== null && (
                        <Button
                          ref={(node) => {
                            if (node) removeButtons.current.set(account, node)
                            else removeButtons.current.delete(account)
                          }}
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={t('unassign', { name })}
                          onClick={() => {
                            if (removing) return
                            setFailed(false)
                            setConfirmingId(account)
                          }}
                        >
                          <UserMinus size={14} aria-hidden="true" />
                        </Button>
                      )
                    }
                  />
                )}
              </li>
            )
          })}
        </ul>
      )}
      {failed && (
        <p className={styles.error} role="alert">
          {t('unassignFailed')}
        </p>
      )}
    </div>
  )
}

const Bdi = (chunks: React.ReactNode) => <bdi>{chunks}</bdi>
