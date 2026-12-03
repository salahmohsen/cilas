/**
 * The one path of a decision (`decide(key, to)`), on the pending provider. A verdict
 * waits out the undo window there; Reopen is written at once. What landed or was taken
 * back is announced here, and then leaves the queue so the card can be decided again.
 */
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'

import type { ChoiceDecision } from '@/forms/application-status'
import { announce } from '@/portal/feedback/announce'
import type { PauseCause } from '@/portal/pending/machine'
import { usePending, usePendingStore } from '@/portal/pending/pending-provider'

import {
  emailOf,
  mayMove,
  type ApplicantCard,
  type DecisionBody,
  type EmailState,
  type Outcome,
} from './model'
import type { Attention } from './use-card-attention'

/** Focus on the card pauses for its own cause, so the ring's focus and the card's never clear each other. */
const PAUSE_CAUSE = { hover: 'hover', focus: 'card' } as const satisfies Record<
  Attention,
  PauseCause
>

/** The preview's address for a decision. Its provider answers it on the page. */
const DECIDE_URL = '/preview/applicants/decide'

/** A frame later, so it replaces what the board says about the same drop. */
export const announceLast = (message: string) => {
  requestAnimationFrame(() => announce(message))
}

export function useDecisions(onUndone: (key: string) => void) {
  const t = useTranslations('Portal.applicants')
  const store = usePendingStore()
  usePending()
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({})
  const changes = useRef(0)
  const queue = store.getSnapshot()

  const record = (key: string, decision: ChoiceDecision, email: EmailState | null) => {
    const order = ++changes.current
    setOutcomes((was) => ({ ...was, [key]: { decision, email, order } }))
  }

  // One word for each state of each item: the effect below runs when it changes.
  const states = [...queue].map(([key, item]) => `${key}=${item.state}`).join(' ')
  useEffect(() => {
    for (const [key, item] of store.getSnapshot()) {
      if (item.state === 'sent') {
        const email = emailOf(item.result)
        record(key, (item.request.body as DecisionBody).to, email)
        if (email) announce(t(email === 'failed' ? 'announce.emailFailed' : 'announce.emailSent'))
      } else if (item.state === 'undone') {
        announce(t('announce.undone', { name: item.label }))
        onUndone(key)
      } else continue
      // After the provider has read this state for its toast.
      queueMicrotask(() => store.dismiss(key))
    }
    // Only a change of state acts.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [states])

  return {
    outcomes,
    queue,
    /** False when the move is not legal or the card already waits. */
    decide(card: ApplicantCard, to: ChoiceDecision): boolean {
      if (card.pending || !mayMove(card.decision, to)) return false
      if (to === 'pending') {
        record(card.key, to, null)
        announceLast(t('announce.reopened'))
        return true
      }
      return store.decide({
        key: card.key,
        label: card.application.name,
        toastLine: (n) => t(`line.${to}`, { n }),
        request: { url: DECIDE_URL, body: { to } satisfies DecisionBody },
      })
    },
    resend(card: ApplicantCard) {
      record(card.key, card.decision, 'sent')
      announce(t('announce.emailSent'))
    },
    undo: (key: string) => store.undo(key),
    /** A countdown stands still while the pointer or focus is on its card. */
    hold(key: string, cause: Attention, on: boolean) {
      if (on) store.pause(key, PAUSE_CAUSE[cause])
      else store.resume(key, PAUSE_CAUSE[cause])
    },
  }
}
