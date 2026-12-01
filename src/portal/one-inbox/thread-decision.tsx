import { Undo2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect, useId, useRef } from 'react'

import { Badge, type BadgeTone } from '@/components/arc/badge/badge'
import { Button, type ButtonVariant } from '@/components/arc/button/button'
import { Kbd } from '@/components/arc/kbd/kbd'
import { RadioGroup } from '@/components/arc/radio-group/radio-group'
import { Select } from '@/components/arc/select/select'

import type { DecisionChoice, PendingDecision } from './inbox-state'
import { Countdown, UndoRing, usePendingLabel } from './pending-line'
import { lastVersion, liveOf, movesFor, type Move } from './thread-model'
import type { ItemStatus, ItemThread, PublishTier } from './types'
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
  decline: 'ghost',
  keep: 'secondary',
  withdraw: 'ghost',
}

const MOVE_LABELS = {
  approve: 'approve',
  decline: 'decline',
  remove: 'remove',
  keep: 'keep',
  withdraw: 'withdraw',
} as const satisfies Record<Move, string>

/**
 * The status of an item and what the viewer may do with it (`thread.decision`),
 * in the first part of Details. While a decision waits, Undo replaces the buttons.
 */
export function ThreadDecision({
  thread,
  status,
  choice,
  pending,
  onChoose,
  onDecide,
  onSendVersion,
  onUndo,
}: {
  thread: ItemThread
  status: ItemStatus
  choice: DecisionChoice
  pending: PendingDecision | undefined
  onChoose: (choice: DecisionChoice) => void
  onDecide: (move: Move) => void
  onSendVersion: () => void
  onUndo: () => void
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox')
  const label = usePendingLabel()
  const draftId = useId()
  const cycleRef = useRef<HTMLButtonElement>(null)
  const { canDecide, canSend, cycles, tiers, defaultTier } = thread.decision
  const moves = movesFor(status, thread.decision)
  const asksTier = moves.includes('approve')
  const cycleMissing = Boolean(asksTier && cycles && choice.cycleMissing)

  useEffect(() => {
    const trigger = cycleRef.current
    if (!cycleMissing) {
      trigger?.removeAttribute('aria-invalid')
      return
    }
    trigger?.setAttribute('aria-invalid', 'true')
  }, [cycleMissing])

  const draftCount = thread.ownerDraft.length
  const version = lastVersion(thread.events)
  const offersSend = canSend && status !== 'removal'
  const tier = liveOf(thread).tier
  const closedHint =
    status !== 'published'
      ? t('decision.closedHint')
      : tier
        ? t('decision.publishedHint', { tier: t(`tier.${tier}`) })
        : t('decision.publishedHintNoTier')

  return (
    <section
      className={styles.decision}
      aria-label={t('details.decision')}
      tabIndex={-1}
      data-inbox-focus="decision"
      data-inbox-decision={thread.key}
    >
      <div>
        <StatusBadge status={status} />
      </div>
      {/* Mounted with no text, so a screen reader hears the words that arrive in it. */}
      <span className="sr-only" role="status">
        {pending ? label(pending) : ''}
      </span>
      {pending ? (
        <>
          <p className={styles.pending}>
            <UndoRing endsAt={pending.endsAt} />
            <span aria-hidden="true">{label(pending)}</span>
            <span aria-hidden="true">·</span>
            <Countdown endsAt={pending.endsAt} />
          </p>
          <div className={styles.buttons}>
            <Button
              type="button"
              variant="secondary"
              data-inbox-focus="undo"
              aria-keyshortcuts="U"
              onClick={onUndo}
            >
              <Undo2 size={16} aria-hidden="true" />
              {t('pending.undo')}
              <Kbd size="sm" aria-hidden="true">
                U
              </Kbd>
            </Button>
          </div>
        </>
      ) : (
        <>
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
                value={choice.cycle ?? ''}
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
          {offersSend && (
            <p className={styles.line} id={draftId}>
              {draftCount > 0
                ? t('decision.draftHas', { n: draftCount, version })
                : t('decision.draftNone', { version })}
            </p>
          )}
          {(moves.length > 0 || offersSend) && (
            <div className={styles.buttons}>
              {offersSend && (
                <Button
                  type="button"
                  data-inbox-focus="decide"
                  aria-disabled={draftCount === 0 || undefined}
                  aria-describedby={draftId}
                  onClick={draftCount === 0 ? undefined : onSendVersion}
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
                    data-inbox-focus={!offersSend && index === 0 ? 'decide' : undefined}
                    data-inbox-move={move}
                    onClick={() => onDecide(move)}
                  >
                    {move === 'withdraw' && status === 'removal'
                      ? t('decision.withdrawRequest')
                      : t(`decision.${MOVE_LABELS[move]}`)}
                  </Button>
                )
              })}
            </div>
          )}
          {canDecide && moves.length === 0 && <p className={styles.line}>{closedHint}</p>}
          {canSend && !canDecide && moves.length > 0 && (
            <p className={styles.line}>{t('decision.ownerNote')}</p>
          )}
        </>
      )}
      <p className={styles.preview}>{t('decision.preview')}</p>
    </section>
  )
}
