'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState, type ReactNode } from 'react'

import { Button } from '@/components/arc/button/button'
import { useRouter } from '@/i18n/navigation'
import { PendingRing } from '@/portal/pending/pending-ring'
import { usePendingStore, usePendingItem } from '@/portal/pending/pending-provider'

import { landFocus, requestFocus, setRefusal, takeFocus, type Refusal } from './review-drafts'
import styles from './review.module.css'

/** Rows undone in one commit (Undo all) select one pane: the first decided. */
type Undone = {
  key: string
  path: string
  refusal: Refusal | null
  push: (path: string) => void
}
let undone: Undone[] = []

/** What a refused decision said, kept with the copy it was about. */
const refusalFrom = (
  status: number | undefined,
  result: unknown,
  body: unknown,
): Refusal | null => {
  if (status !== 400) return null
  const said =
    typeof result === 'object' && result !== null ? (result as Record<string, unknown>) : {}
  const sent = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {}
  return {
    field: typeof said.field === 'string' ? said.field : 'to',
    message: typeof said.error === 'string' ? said.error : null,
    updatedAt: typeof sent.updatedAt === 'string' ? sent.updatedAt : null,
  }
}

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
  const row = useRef<HTMLLIElement>(null)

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

  // Each render asks: a route change that mounts the page again drops the focus that landed first.
  useEffect(() => {
    if (takeFocus(itemKey)) landFocus(itemKey)
  })

  // The row of the open pane is in view in the list, however far down it is.
  useEffect(() => {
    if (selected) row.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [selected])

  useEffect(() => {
    if (state === 'sent') router.refresh()
    if (state !== 'undone') return
    undone.push({
      key: itemKey,
      path,
      refusal: refusalFrom(
        view?.status,
        view?.result,
        store.getSnapshot().get(itemKey)?.request.body,
      ),
      push: (to) => router.push(to),
    })
    queueMicrotask(() => {
      const batch = undone
      undone = []
      if (batch.length === 0) return
      const order = [...store.getSnapshot().keys()]
      batch.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key))
      for (const { key, refusal } of batch) {
        setRefusal(key, refusal)
        store.dismiss(key)
      }
      const [first] = batch
      // The first decided row comes back selected, and takes focus when its pane shows.
      requestFocus(first!.key, first!.path)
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
      ref={row}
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
