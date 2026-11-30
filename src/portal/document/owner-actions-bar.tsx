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
import { RestoreLine } from './restore-line'

type Line =
  | { kind: 'decided' }
  | { kind: 'refused' }
  | { kind: 'busy' }
  | { kind: 'discarded'; restoreFrom: number | null }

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
  const { toast, dismiss } = useToastStack()
  const box = useRef<HTMLDivElement>(null)
  const wantsFocus = useRef(false)
  const discardToast = useRef<string | null>(null)
  const seen = useRef(statusKey)
  const [working, setWorking] = useState<OwnerButton | 'restore' | null>(null)
  const [line, setLine] = useState<Line | null>(null)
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
    setWorking(which)
    try {
      const result = await act({ collection, id, ...input })
      if (!result.ok) {
        setLine({ kind: result.reason === 'decided' ? 'decided' : result.reason })
        wantsFocus.current = result.reason === 'decided'
        return
      }
      wantsFocus.current = true
      if (input.move === 'discard') {
        const restoreFrom = result.restoreFrom ?? null
        setLine({ kind: 'discarded', restoreFrom })
        discardToast.current = toast({
          type: 'success',
          title: t('discarded'),
          ...(restoreFrom !== null && {
            action: { label: t('restore'), onClick: () => void restore(restoreFrom) },
          }),
        })
      } else {
        if (input.move === 'restore' && discardToast.current) dismiss(discardToast.current)
        discardToast.current = null
        setLine(null)
      }
    } catch {
      setLine({ kind: 'refused' })
    } finally {
      setWorking(null)
    }
  }

  const restore = (from: number) => run('restore', { move: 'restore', from })

  if (buttons.length === 0 && !line) return null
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
      {line?.kind === 'discarded' && (
        <RestoreLine
          busy={working === 'restore'}
          onRestore={line.restoreFrom === null ? null : () => void restore(line.restoreFrom!)}
        />
      )}
      {line?.kind === 'decided' && (
        <p role="status" className={styles.line}>
          {t('decided')}
        </p>
      )}
      {(line?.kind === 'refused' || line?.kind === 'busy') && (
        <p role="alert" className={styles.line}>
          {t(line.kind)}
        </p>
      )}
    </div>
  )
}
