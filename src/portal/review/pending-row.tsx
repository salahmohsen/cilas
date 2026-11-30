'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useState, type ReactNode } from 'react'

import { Button } from '@/components/arc/button/button'
import { useRouter } from '@/i18n/navigation'
import { PendingRing } from '@/portal/pending/pending-ring'
import { usePendingStore, usePendingItem } from '@/portal/pending/pending-provider'

import { clearDraft, focusToken, requestFocus, setRefusal, takeFocus } from './review-drafts'
import styles from './review.module.css'

/** Rows undone in one commit (Undo all) select one pane: the first decided. */
type Undone = { key: string; path: string; field: string | null; push: (path: string) => void }
let undone: Undone[] = []

/**
 * One row of the To review list. A row with no decision is its children. A row
 * with one is busy: it adds the undo line, **Undo** and the ring, all siblings
 * of the title link. When the decision is undone or refused, the row is a normal
 * row again, selected, and the title link takes focus.
 */
export function PendingRow({
  itemKey,
  label,
  path,
  selected,
  children,
}: {
  itemKey: string
  label: string
  /** The row's pane route, without the locale. */
  path: string
  selected: boolean
  children: ReactNode
}): React.JSX.Element {
  const t = useTranslations('Portal.pending')
  const tReview = useTranslations('Portal.review')
  const store = usePendingStore()
  const view = usePendingItem(itemKey)
  const router = useRouter()
  const [, tick] = useState(0)
  const state = view?.state
  const refusalField =
    view?.result && typeof view.result === 'object' && 'field' in view.result
      ? String((view.result as { field: unknown }).field)
      : null

  // The line counts down on its own: the ring has the live count for the eye, this is the text.
  useEffect(() => {
    if (state !== 'pending') return
    let id = 0
    const loop = () => {
      tick((n) => n + 1)
      id = store.clock.setTimeout(loop, 250)
    }
    id = store.clock.setTimeout(loop, 250)
    return () => store.clock.clearTimeout(id)
  }, [state, store])

  useEffect(() => {
    if (takeFocus(itemKey)) focusToken(itemKey)
  })

  useEffect(() => {
    if (state === 'sent') {
      clearDraft(itemKey)
      router.refresh()
    }
    if (state !== 'undone') return
    const status = view?.status
    undone.push({
      key: itemKey,
      path,
      field: status === 400 ? (refusalField ?? 'to') : null,
      push: (to) => router.push(to),
    })
    queueMicrotask(() => {
      const batch = undone
      undone = []
      if (batch.length === 0) return
      const order = [...store.getSnapshot().keys()]
      batch.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key))
      for (const { key, field } of batch) {
        setRefusal(key, field)
        store.dismiss(key)
      }
      const [first] = batch
      // The first decided row comes back selected, and takes focus when its pane shows.
      requestFocus(first!.key)
      first!.push(first!.path)
    })
    // The view changes only when the item does.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  const item = store.getSnapshot().get(itemKey)
  const active = state === 'pending' || state === 'paused'
  const n = view ? Math.ceil(view.remainingMs / 1000) : 0
  const line = (() => {
    if (!view || state === 'undone') return null
    if (state === 'paused') return t('paused')
    if (state === 'pending') return item?.toastLine?.(n) ?? t('decision', { n })
    if (state === 'committing') return tReview('sending')
    if (state === 'failed') return t(view.status === 403 ? 'signInAgain' : 'notSaved')
    const emailed =
      view.result && typeof view.result === 'object' && 'emailed' in view.result
        ? view.result.emailed
        : undefined
    return t(emailed === null ? 'decided' : emailed === false ? 'emailFailed' : 'emailSent')
  })()

  return (
    <li
      className={styles.row}
      aria-busy={line ? true : undefined}
      data-selected={selected || undefined}
      data-pending-row={state}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !active) return
        event.preventDefault()
        store.undo(itemKey)
      }}
    >
      <div className={styles.rowMain}>{children}</div>
      {line && (
        <div className={styles.pendingLine} data-pending-line>
          <p className={styles.pendingText}>{line}</p>
          <div className={styles.pendingActions}>
            {state === 'failed' && view?.status !== 403 && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => store.retry(itemKey)}
              >
                {t('tryAgain')}
              </Button>
            )}
            {(active || state === 'failed') && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => store.undo(itemKey)}
              >
                {t('undo')}
              </Button>
            )}
            {active && <PendingRing itemKey={itemKey} label={label} />}
          </div>
        </div>
      )}
    </li>
  )
}
