import { Undo2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'

import { Badge, type BadgeTone } from '@/components/arc/badge/badge'
import { Button, type ButtonVariant } from '@/components/arc/button/button'
import { Kbd } from '@/components/arc/kbd/kbd'
import { RadioGroup } from '@/components/arc/radio-group/radio-group'
import { Select } from '@/components/arc/select/select'
import { Textarea } from '@/components/arc/textarea/textarea'
import { isOpenStatus, type StatusOutcome } from '@/lib/thread-state'

import type { DecisionChoice } from './inbox-state'
import type { AdminMove, PendingDecision, Refusal } from './pending-decisions'
import { usePendingLabel } from './pending-line'
import { lastVersion, liveOf, movesFor, OUTCOME_OF, type Move } from './thread-model'
import type { Actor, ItemStatus, ItemThread, PublishTier, StatusEvent } from './types'
import type { EventText } from './use-event-text'
import styles from './details.module.css'

/** Status colour only for a status that needs it; every status has its words. */
const STATUS_TONES: Record<ItemStatus, BadgeTone> = {
  sent: 'neutral',
  edits: 'neutral',
  discussion: 'neutral',
  removal: 'warning',
  published: 'success',
  declined: 'neutral',
  removed: 'neutral',
  withdrawn: 'neutral',
}

export function StatusBadge({ status }: { status: ItemStatus }): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox.status')
  return (
    <Badge tone={STATUS_TONES[status]} size="sm">
      {t(status)}
    </Badge>
  )
}

/** A decider's first move is the one primary button. Each other move has its look here. */
const SECOND_MOVE_VARIANTS: Partial<Record<Move, ButtonVariant>> = {
  decline: 'secondary',
  keep: 'secondary',
  withdraw: 'ghost',
}

/** The moves that tell the owner no, so the review rules want a note (`review-moves.ts`). */
const NOTE_MOVES: readonly Move[] = ['decline', 'keep']

const MOVE_LABELS = {
  approve: 'approve',
  decline: 'decline',
  remove: 'remove',
  keep: 'keep',
  withdraw: 'withdraw',
} as const satisfies Record<Move, string>

export type OwnerProblem = 'refused' | 'busy' | 'decided'

/** "Approved and published by Nadia, 2 Dec 2026": what was decided, by whom and when. */
function DecidedLine({
  outcome,
  actor,
  at,
  text,
}: {
  outcome: StatusOutcome
  /** Absent: the reader's own decision, which the data does not show yet. */
  actor?: Actor
  at: string
  text: EventText
}) {
  const t = useTranslations('Portal.oneInbox.decided')
  const self = !actor || text.isSelf(actor)
  return (
    <p className={styles.decided} data-decided={outcome}>
      {t(outcome, { self: String(self), name: actor?.name ?? '', date: text.day(at) })}
    </p>
  )
}

/** The waiting decision: one line, with Undo for as long as the provider allows it. */
function WaitingDecision({
  pending,
  now,
  text,
  onUndo,
  onRetry,
}: {
  pending: PendingDecision
  now: string
  text: EventText
  onUndo: () => void
  onRetry: () => void
}) {
  const t = useTranslations('Portal.oneInbox.pending')
  const tPending = useTranslations('Portal.pending')
  const failed = pending.state === 'failed'
  const undoable = pending.state === 'pending' || pending.state === 'paused' || failed
  return (
    <div className={styles.waiting}>
      {failed ? (
        <p className={styles.decided} role="alert">
          {tPending(pending.signedOut ? 'signInAgain' : 'notSaved')}
        </p>
      ) : (
        <DecidedLine outcome={OUTCOME_OF[pending.move]} at={now} text={text} />
      )}
      {failed && !pending.signedOut && (
        <button type="button" className={styles.undo} onClick={onRetry}>
          {tPending('tryAgain')}
        </button>
      )}
      {undoable && (
        <button
          type="button"
          className={styles.undo}
          data-inbox-focus="undo"
          aria-keyshortcuts="U"
          onClick={onUndo}
        >
          <Undo2 size={14} aria-hidden="true" />
          {t('undo')}
          <Kbd size="sm" aria-hidden="true">
            U
          </Kbd>
        </button>
      )}
    </div>
  )
}

/**
 * The status of an item and what the viewer may do with it (`thread.decision`),
 * in the first part of Details. A decided item says who decided and when.
 */
export function ThreadDecision({
  thread,
  status,
  choice,
  pending,
  refusal,
  now,
  text,
  busy,
  problem,
  onChoose,
  onDecide,
  onWithdraw,
  onSendVersion,
  onUndo,
  onRetry,
}: {
  thread: ItemThread
  status: ItemStatus
  choice: DecisionChoice
  pending: PendingDecision | undefined
  /** The server refused the last decision on this copy. */
  refusal: Refusal | undefined
  now: string
  text: EventText
  /** The owner move that runs now. */
  busy: 'send' | 'withdraw' | null
  /** Why the last owner move did not go through. */
  problem: OwnerProblem | undefined
  onChoose: (choice: DecisionChoice) => void
  onDecide: (move: AdminMove) => void
  onWithdraw: () => void
  onSendVersion: () => void
  onUndo: () => void
  onRetry: () => void
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox')
  const label = usePendingLabel()
  const draftId = useId()
  const cycleRef = useRef<HTMLButtonElement>(null)
  const noteRef = useRef<HTMLTextAreaElement>(null)
  const section = useRef<HTMLElement>(null)
  const { canDecide, canSend, cycles, tiers, defaultTier, defaultCycle } = thread.decision
  const moves = movesFor(status, thread.decision)
  const asksTier = moves.includes('approve')
  const asksNote = moves.some((move) => NOTE_MOVES.includes(move))
  const cycleMissing = Boolean(asksTier && cycles && choice.cycleMissing)

  useEffect(() => {
    const trigger = cycleRef.current
    if (!cycleMissing) {
      trigger?.removeAttribute('aria-invalid')
      return
    }
    trigger?.setAttribute('aria-invalid', 'true')
  }, [cycleMissing])

  // Undo leaves with the undo window. Focus that was on it stays on the decision.
  const [focusInside, setFocusInside] = useState(false)
  const undoable = pending?.state === 'pending' || pending?.state === 'paused'
  const wasUndoable = useRef(undoable)
  useLayoutEffect(() => {
    if (wasUndoable.current && !undoable && pending && focusInside) section.current?.focus()
    wasUndoable.current = undoable
  }, [undoable, pending, focusInside])

  const draft = thread.ownerDraft
  const draftCount = draft?.length ?? 0
  const version = lastVersion(thread.events)
  // A closed item says its last decision. An item that opens again says nothing of it.
  const decided = isOpenStatus(status)
    ? undefined
    : thread.events.findLast((event): event is StatusEvent => event.kind === 'status')
  const tier = liveOf(thread).tier
  const hint = isOpenStatus(status)
    ? t('decision.waitsOwner')
    : status !== 'published'
      ? t('decision.closedHint')
      : tier
        ? t('decision.publishedHint', { tier: t(`tier.${tier}`) })
        : t('decision.publishedHintNoTier')

  return (
    <section
      ref={section}
      className={styles.decision}
      aria-label={t('details.decision')}
      tabIndex={-1}
      data-inbox-focus="decision"
      data-inbox-decision={thread.key}
      onFocus={() => setFocusInside(true)}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget))
          setFocusInside(false)
      }}
    >
      {!pending && !decided && (
        <div>
          <StatusBadge status={status} />
        </div>
      )}
      {/* Mounted with no text, so a screen reader hears the words that arrive in it. */}
      <span className="sr-only" role="status">
        {pending && pending.state !== 'failed' ? label(pending) : ''}
      </span>
      {pending ? (
        <WaitingDecision
          pending={pending}
          now={now}
          text={text}
          onUndo={onUndo}
          onRetry={onRetry}
        />
      ) : (
        <>
          {decided && (
            <DecidedLine
              outcome={decided.status}
              actor={decided.actor}
              at={decided.at}
              text={text}
            />
          )}
          {refusal && (
            <p className={`${styles.line} ${styles.error}`} role="alert">
              {refusal.stale ? t('decision.stale') : (refusal.message ?? t('decision.refused'))}
            </p>
          )}
          {asksTier && tiers.length > 0 && defaultTier && (
            <RadioGroup
              label={t(cycles ? 'decision.courseTier' : 'decision.publishAs')}
              description={
                thread.requestedTier
                  ? t('decision.asks', { tier: t(`tier.${thread.requestedTier}`) })
                  : undefined
              }
              options={tiers.map((value) => ({ value, label: t(`tier.${value}`) }))}
              value={choice.tier ?? defaultTier}
              onValueChange={(value) => onChoose({ tier: value as PublishTier })}
            />
          )}
          {asksTier && cycles && (
            <div>
              <Select
                ref={cycleRef}
                label={t('decision.cycle')}
                placeholder={t('decision.chooseCycle')}
                value={choice.cycle ?? defaultCycle ?? ''}
                onValueChange={(cycle) => onChoose({ cycle, cycleMissing: false })}
                description={
                  cycleMissing ? (
                    <span className={styles.error} role="alert">
                      {t('decision.cycleError')}
                    </span>
                  ) : undefined
                }
                options={cycles.map(({ id, title }) => ({ value: id, label: title }))}
              />
            </div>
          )}
          {asksNote && (
            <Textarea
              ref={noteRef}
              label={t('decision.note')}
              description={t(
                moves.includes('keep') ? 'decision.noteHintKeep' : 'decision.noteHint',
              )}
              error={choice.noteMissing ? t('decision.noteError') : undefined}
              rows={2}
              dir="auto"
              data-inbox-focus="note"
              value={choice.note ?? ''}
              onChange={(event) => onChoose({ note: event.target.value, noteMissing: false })}
            />
          )}
          {draft && (
            <p className={styles.line} id={draftId}>
              {draftCount > 0
                ? t('decision.draftHas', { n: draftCount, version })
                : t('decision.draftNone', { version })}
            </p>
          )}
          {(moves.length > 0 || draft) && (
            <div className={styles.buttons}>
              {draft && (
                <Button
                  type="button"
                  data-inbox-focus="decide"
                  aria-disabled={draftCount === 0 || undefined}
                  aria-describedby={draftId}
                  loading={busy === 'send'}
                  onClick={draftCount === 0 || busy ? undefined : onSendVersion}
                >
                  {t('decision.sendVersion')}
                </Button>
              )}
              {moves.map((move, index) => {
                const primary = canDecide && index === 0
                return (
                  <Button
                    key={move}
                    type="button"
                    variant={primary ? 'primary' : SECOND_MOVE_VARIANTS[move]}
                    data-inbox-focus={!draft && index === 0 ? 'decide' : undefined}
                    data-inbox-move={move}
                    loading={move === 'withdraw' && busy === 'withdraw'}
                    onClick={() => {
                      if (move === 'withdraw') {
                        if (!busy) onWithdraw()
                        return
                      }
                      if (NOTE_MOVES.includes(move) && !choice.note?.trim()) {
                        onChoose({ noteMissing: true })
                        noteRef.current?.focus()
                        return
                      }
                      onDecide(move)
                    }}
                  >
                    {move === 'withdraw' && status === 'removal'
                      ? t('decision.withdrawRequest')
                      : t(`decision.${MOVE_LABELS[move]}`)}
                  </Button>
                )
              })}
            </div>
          )}
          {problem && (
            <p className={`${styles.line} ${styles.error}`} role="alert">
              {t(`decision.owner.${problem}`)}
            </p>
          )}
          {canDecide && moves.length === 0 && !decided && <p className={styles.line}>{hint}</p>}
          {canSend && !canDecide && moves.length > 0 && (
            <p className={styles.line}>{t('decision.ownerNote')}</p>
          )}
        </>
      )}
    </section>
  )
}
