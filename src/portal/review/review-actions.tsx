'use client'

import { useFormatter, useTranslations } from 'next-intl'
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'

import { Button } from '@/components/arc/button/button'
import { Select } from '@/components/arc/select/select'
import { Textarea } from '@/components/arc/textarea/textarea'
import { useRouter } from '@/i18n/navigation'
import type { ReviewRequest, Tier } from '@/lib/review'
import type { ReviewedCollection } from '@/lib/reviewed-fields'
import { announce } from '@/portal/feedback/announce'
import { usePending, usePendingItem, usePendingStore } from '@/portal/pending/pending-provider'

import {
  draftOf,
  refusalOf,
  requestRowFocus,
  saveDraft,
  setRefusal,
  subscribeRefusals,
} from './review-drafts'
import { reviewKey } from './review-key'
import styles from './review.module.css'

/** What the decision needs of a document. It is slim on purpose: the pane crosses to the client here. */
export type ReviewActionsPane = {
  collection: ReviewedCollection
  id: number
  title: string
  /** The copy the admin saw: the endpoint refuses a decision on any other. */
  updatedAt: string
  waitsOnAdmin: boolean
  asked: ReviewRequest | null
  /** An article's requested tier: where Publish as starts. */
  requestedTier: 'community' | 'public' | null
  cycles: { id: number; title: string }[]
  /** The cycle and tier of a live course: where an edit's approval starts. */
  live: { cycle: number | null; tier: Tier } | null
  /** People an approval makes fellows. */
  newFellows: string[]
}

type MoveId = 'approve' | 'changes' | 'decline' | 'remove' | 'keep'

/** The decisions of each kind of request: where they go, whether they need a note, and the line the undo window shows. */
const MOVES: Record<
  MoveId,
  { to: 'approved' | 'changes_requested' | 'rejected' | 'draft'; note: boolean; line: string }
> = {
  approve: { to: 'approved', note: false, line: 'approving' },
  changes: { to: 'changes_requested', note: true, line: 'askingForChanges' },
  decline: { to: 'rejected', note: true, line: 'declining' },
  remove: { to: 'draft', note: false, line: 'removing' },
  keep: { to: 'rejected', note: true, line: 'keeping' },
}

const BUTTONS: Record<'changes' | 'removal', MoveId[]> = {
  changes: ['approve', 'changes', 'decline'],
  removal: ['remove', 'keep'],
}

const tierOf = (pane: ReviewActionsPane): 'community' | 'public' => {
  if (pane.collection === 'articles') return pane.requestedTier ?? 'community'
  return pane.live && pane.live.tier !== 'owner' ? pane.live.tier : 'public'
}

const TIERS = ['community', 'public'] as const

/**
 * The admin's decision on one waiting document: Approve and publish (with
 * Publish as, or Cycle and Tier), Ask for changes, Decline, or for a removal
 * request Remove from the site and Keep it published. A press validates, then
 * hands the decision to the pending provider, which waits out the undo window
 * and sends it to `/api/{collection}/{id}/review`. Nothing else sends it.
 */
export function ReviewActions({
  pane,
  rows,
}: {
  pane: ReviewActionsPane
  /** Every row of the list, oldest first: where focus goes after a decision. */
  rows: { key: string; path: string }[]
}): React.JSX.Element | null {
  const t = useTranslations('Portal.review')
  const tPending = useTranslations('Portal.pending')
  const tTier = useTranslations('Portal.document.option.requested_tier')
  const format = useFormatter()
  const router = useRouter()
  const store = usePendingStore()
  const pending = usePending()
  const { collection } = pane
  const key = reviewKey(collection, pane.id)
  const own = usePendingItem(key)
  const refusal = useSyncExternalStore(
    subscribeRefusals,
    () => refusalOf(key),
    () => null,
  )
  const [initial] = useState(() => draftOf(key))
  const [note, setNote] = useState(initial?.note ?? '')
  const [tier, setTier] = useState(initial?.tier ?? tierOf(pane))
  const [cycle, setCycle] = useState(
    initial?.cycle ?? (pane.live?.cycle ? String(pane.live.cycle) : ''),
  )
  const [gaps, setGaps] = useState<{ note: boolean; cycle: boolean }>({ note: false, cycle: false })
  const bar = useRef<HTMLElement>(null)
  const noteField = useRef<HTMLTextAreaElement>(null)
  const cycleField = useRef<HTMLButtonElement>(null)

  useEffect(() => saveDraft(key, { note, tier, cycle }), [key, note, tier, cycle])

  const cycleError = gaps.cycle || refusal === 'cycle'
  const noteError = gaps.note || refusal === 'note'
  // A refusal names its field: focus goes there once, as it does for a gap found on press.
  useEffect(() => {
    if (refusal === 'cycle') cycleField.current?.focus()
    else if (refusal === 'note') noteField.current?.focus()
  }, [refusal])
  useEffect(() => {
    if (cycleError) cycleField.current?.setAttribute('aria-invalid', 'true')
    else cycleField.current?.removeAttribute('aria-invalid')
  }, [cycleError])

  const showing = pane.waitsOnAdmin && !(own && own.state !== 'undone')

  // The page keeps the last row and focused fields clear of this bar when it sticks to the screen edge.
  useLayoutEffect(() => {
    const node = bar.current
    if (!node) return
    const root = document.documentElement.style
    const measure = () => root.setProperty('--review-actions-block-size', `${node.offsetHeight}px`)
    measure()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    observer?.observe(node)
    return () => {
      observer?.disconnect()
      root.removeProperty('--review-actions-block-size')
    }
  }, [showing])

  if (!pane.waitsOnAdmin) return null

  if (!showing) {
    const free = rows.filter((row) => !pending.getView(row.key)).length
    return (
      <p className={styles.queued} data-review-queued>
        {free === 0 ? t('nothingElse') : t('queued')}
      </p>
    )
  }

  const isCourse = collection === 'courses'
  const buttons = BUTTONS[pane.asked === 'removal' ? 'removal' : 'changes']

  const labelOf = (move: MoveId) =>
    move === 'approve' && pane.newFellows.length > 0
      ? t('actions.approveFellows', { names: format.list(pane.newFellows) })
      : t(`actions.${move}`)

  const press = (move: MoveId) => {
    const { to, note: needsNote, line } = MOVES[move]
    const trimmed = note.trim()
    const next = {
      note: needsNote && trimmed === '',
      cycle: move === 'approve' && isCourse && cycle === '',
    }
    setGaps(next)
    if (next.cycle || next.note) {
      // The fields mount in the same render, so focus waits for it.
      queueMicrotask(() => (next.cycle ? cycleField.current : noteField.current)?.focus())
      return
    }
    setRefusal(key, null)
    const approving = move === 'approve'
    const queued = pending.decide({
      key,
      label: pane.title,
      toastLine: (n) => tPending(line as 'approving', { n }),
      focus: () => requestRowFocus(key),
      request: {
        url: `/api/${collection}/${pane.id}/review`,
        body: {
          to,
          note: trimmed || null,
          ...(approving && collection !== 'publications' ? { tier } : {}),
          ...(approving && isCourse ? { cycle: Number(cycle) } : {}),
          updatedAt: pane.updatedAt,
        },
      },
    })
    if (!queued) return
    const at = rows.findIndex((row) => row.key === key)
    const others = [...rows.slice(at + 1), ...rows.slice(0, Math.max(at, 0))]
    const nextRow = others.find((row) => !pending.getView(row.key))
    if (nextRow) {
      requestRowFocus(nextRow.key)
      router.push(nextRow.path)
    } else {
      document.querySelector<HTMLElement>('[data-review-heading]')?.focus()
      router.push('/spaces/review')
    }
    // The toast is up now; its own reading comes first, then how many rows are left.
    store.clock.setTimeout(() => {
      const left = rows.filter((row) => !store.getView(row.key)).length
      announce(t('left', { n: left }))
    }, 500)
  }

  return (
    <section
      ref={bar}
      className={styles.actions}
      aria-label={t('actions.label')}
      data-review-actions
    >
      <div className={styles.fields}>
        {collection === 'articles' && (
          <Select
            label={t('actions.publishAs')}
            value={tier}
            onValueChange={(value) => setTier(value as 'community' | 'public')}
            options={TIERS.map((value) => ({ value, label: tTier(value) }))}
          />
        )}
        {isCourse && (
          <>
            <Select
              ref={cycleField}
              label={t('actions.cycle')}
              placeholder={t('actions.cyclePlaceholder')}
              value={cycle}
              onValueChange={(value) => {
                setCycle(value)
                setGaps((was) => ({ ...was, cycle: false }))
                setRefusal(key, null)
              }}
              description={cycleError ? t('errors.cycle') : undefined}
              options={pane.cycles.map(({ id, title }) => ({ value: String(id), label: title }))}
            />
            <Select
              label={t('actions.tier')}
              value={tier}
              onValueChange={(value) => setTier(value as 'community' | 'public')}
              options={TIERS.map((value) => ({ value, label: tTier(value) }))}
            />
          </>
        )}
        <Textarea
          ref={noteField}
          label={t('actions.note')}
          description={pane.asked === 'removal' ? t('actions.noteHintKeep') : t('actions.noteHint')}
          error={noteError ? t('errors.note') : undefined}
          rows={2}
          value={note}
          onChange={(event) => {
            setNote(event.target.value)
            setGaps((was) => ({ ...was, note: false }))
            if (refusal === 'note') setRefusal(key, null)
          }}
        />
      </div>
      {refusal && refusal !== 'note' && refusal !== 'cycle' && (
        <p role="alert" className={styles.refusal}>
          {t('errors.server')}
        </p>
      )}
      <div className={styles.buttons}>
        {buttons.map((move, index) => (
          <Button
            key={move}
            type="button"
            variant={index === 0 ? 'primary' : 'secondary'}
            data-review-move={move}
            onClick={() => press(move)}
          >
            {labelOf(move)}
          </Button>
        ))}
      </div>
    </section>
  )
}
