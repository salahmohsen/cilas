'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'

import { Button } from '@/components/arc/button/button'
import { useToastStack } from '@/components/arc/toast-stack/toast-stack'
import type { OwnerMove, OwnerMoveResult } from '@/lib/owner-moves'
import type { StatusKey } from '@/lib/review-status'

import styles from './document.module.css'
import type { OwnerMoveInput } from './owner-actions'
import { MOVE_OF, OWNER_BUTTONS, type OwnerButton } from './owner-buttons'
import { useMissingText, type OwnerProblem } from './owner-problem'
import { RestoreLine } from './restore-line'

/** What Restore needs after a discard. It lives apart from the problem, so a failed Restore keeps it. */
type Discarded = { restoreFrom: number | null }

/**
 * The owner's moves on one document. Every button has the same inline size, so
 * nothing shifts when Withdraw gives way to Request removal. After a move the
 * page refreshes (the action does that), and focus goes to the first button of
 * the new state, or to the banner when there is none.
 */
export function OwnerActionsBar({
  collection,
  id,
  statusKey,
  act,
}: {
  collection: OwnerMoveInput['collection']
  id: number
  statusKey: StatusKey
  /** The `ownerMoveAction` server action, passed by the page. */
  act: (input: OwnerMoveInput) => Promise<OwnerMoveResult>
}): React.JSX.Element | null {
  const t = useTranslations('Portal.document')
  const missingText = useMissingText()
  const { toast, dismiss } = useToastStack()
  const box = useRef<HTMLDivElement>(null)
  const wantsFocus = useRef(false)
  const discardToast = useRef<string | null>(null)
  const seen = useRef(statusKey)
  const [working, setWorking] = useState<OwnerButton | 'restore' | null>(null)
  const inFlight = useRef(false)
  const [problem, setProblem] = useState<OwnerProblem | null>(null)
  const [discarded, setDiscarded] = useState<Discarded | null>(null)
  const buttons = OWNER_BUTTONS[statusKey]

  useEffect(() => {
    if (seen.current === statusKey) return
    seen.current = statusKey
    if (!wantsFocus.current) return
    wantsFocus.current = false
    const first = box.current?.querySelector<HTMLElement>('[data-owner-button]')
    ;(first ?? document.querySelector<HTMLElement>('[data-review-banner]'))?.focus()
  }, [statusKey])

  const run = async (which: OwnerButton | 'restore', input: OwnerMove) => {
    // The toast Restore and the inline Restore share this guard, so only one move runs.
    if (inFlight.current) return
    inFlight.current = true
    setWorking(which)
    try {
      const result = await act({ collection, id, ...input })
      if (!result.ok) {
        setProblem(result)
        if (result.reason === 'decided') setDiscarded(null)
        wantsFocus.current = result.reason === 'decided'
        return
      }
      wantsFocus.current = true
      setProblem(null)
      if (input.move === 'discard') {
        const restoreFrom = result.restoreFrom ?? null
        setDiscarded({ restoreFrom })
        discardToast.current = toast({
          type: 'success',
          title: t('discarded'),
          ...(restoreFrom !== null && {
            action: { label: t('restore'), onClick: () => void restore(restoreFrom) },
          }),
        })
      } else {
        if (discardToast.current) dismiss(discardToast.current)
        discardToast.current = null
        setDiscarded(null)
      }
    } catch {
      setProblem({ ok: false, reason: 'refused' })
    } finally {
      inFlight.current = false
      setWorking(null)
    }
  }

  const restore = (from: number) => run('restore', { move: 'restore', from })

  if (buttons.length === 0 && !problem && !discarded) return null
  return (
    <div className={styles.actions} ref={box} role="group" aria-label={t('actions')}>
      {buttons.length > 0 && (
        <div className={styles.buttons}>
          {buttons.map((button) => (
            <Button
              key={button}
              type="button"
              variant="secondary"
              className={styles.button}
              data-owner-button={button}
              loading={working === button}
              disabled={working !== null && working !== button}
              onClick={() => void run(button, { move: MOVE_OF[button] } as OwnerMove)}
            >
              {t(button)}
            </Button>
          ))}
        </div>
      )}
      {discarded && (
        <RestoreLine
          busy={working === 'restore'}
          onRestore={
            discarded.restoreFrom === null ? null : () => void restore(discarded.restoreFrom!)
          }
        />
      )}
      {problem?.reason === 'decided' && (
        <p role="status" className={styles.line}>
          {t('decided')}
        </p>
      )}
      {problem && problem.reason !== 'decided' && (
        <p role="alert" className={styles.line}>
          {problem.reason === 'incomplete' ? missingText(problem) : t(problem.reason)}
        </p>
      )}
    </div>
  )
}
