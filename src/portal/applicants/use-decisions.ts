/**
 * The one path of a decision, on the shell's pending provider. A verdict waits out the
 * undo window there; Reopen and Send again go to the server at once. What landed, was
 * refused or was taken back is announced here, and then leaves the queue so the card
 * can be decided again.
 */
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'

import type { Applicant } from '@/forms/applicants'
import type { ChoiceDecision } from '@/forms/application-status'
import { useToastStack } from '@/components/arc/toast-stack/toast-stack'
import { announce } from '@/portal/feedback/announce'
import { workChanged } from '@/portal/needs/own-work'
import type { PauseCause } from '@/portal/pending/machine'
import { usePending, usePendingStore } from '@/portal/pending/pending-provider'

import {
  emailOf,
  isCardKey,
  mayMove,
  moveUrl,
  standingOutcomes,
  verdictOf,
  type ApplicantCard,
  type EmailState,
  type Outcome,
  type Verdict,
} from './model'
import type { Attention } from './use-card-attention'

/** Focus on the card pauses for its own cause, so the ring's focus and the card's never clear each other. */
const PAUSE_CAUSE = { hover: 'hover', focus: 'card' } as const satisfies Record<
  Attention,
  PauseCause
>

/** What a screen reader hears for each state of the email. */
const EMAIL_WORDS = {
  sent: 'emailSent',
  failed: 'emailFailed',
  decided: 'decided',
} as const satisfies Record<EmailState, string>

/** A frame later, so it replaces what the board says about the same drop. */
export const announceLast = (message: string) => {
  requestAnimationFrame(() => announce(message))
}

/** A move with no undo window. Null when the server did not save it. */
async function sendNow(url: string): Promise<{ result: unknown } | null> {
  try {
    const response = await fetch(url, { method: 'POST', credentials: 'same-origin' })
    return response.ok ? { result: await response.json() } : null
  } catch {
    return null
  }
}

export function useDecisions(applications: readonly Applicant[], onUndone: (key: string) => void) {
  const t = useTranslations('Portal.applicants')
  const router = useRouter()
  const { toast } = useToastStack()
  const store = usePendingStore()
  usePending()
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({})
  const [conflicts, setConflicts] = useState<ReadonlySet<string>>(new Set())
  const [read, setRead] = useState(applications)
  if (read !== applications) {
    setRead(applications)
    setOutcomes((was) => standingOutcomes(was, read, applications))
  }
  const changes = useRef(0)
  const sending = useRef(new Set<string>())
  const queue = store.getSnapshot()

  const record = (key: string, decision: ChoiceDecision, email: EmailState | null) => {
    const order = ++changes.current
    setOutcomes((was) => ({ ...was, [key]: { decision, email, order } }))
  }
  const setConflict = (key: string, on: boolean) => {
    setConflicts((was) => {
      if (was.has(key) === on) return was
      const next = new Set(was)
      if (on) next.add(key)
      else next.delete(key)
      return next
    })
  }
  /** What the server says now beats what the reader did here before. */
  const forget = (key: string) => {
    setOutcomes(({ [key]: _gone, ...others }) => others)
  }

  // One word for each state of each item: the effect below runs when it changes.
  const states = [...queue]
    .filter(([key]) => isCardKey(key))
    .map(([key, item]) => `${key}=${item.state}`)
    .join(' ')
  useEffect(() => {
    for (const [key, item] of store.getSnapshot()) {
      if (!isCardKey(key)) continue
      if (item.state === 'sent') {
        const email = emailOf(item.result)
        record(key, verdictOf(item.request.url), email)
        announce(t(`announce.${EMAIL_WORDS[email]}`))
        // The pending provider has already told the nav counts.
        router.refresh()
      } else if (item.state === 'undone') {
        // A status means the server refused it. An undo by the reader has none.
        if (item.status === undefined) {
          announce(t('announce.undone', { name: item.label }))
        } else {
          forget(key)
          setConflict(key, true)
          announce(t('card.conflict'))
          router.refresh()
        }
        onUndone(key)
      } else continue
      // After the provider has read this state for its toast.
      queueMicrotask(() => store.dismiss(key))
    }
    // Only a change of state acts.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [states])

  /** One request at a time for a card, so a second press sends nothing. */
  const alone = async (key: string, run: () => Promise<boolean>) => {
    if (sending.current.has(key)) return false
    sending.current.add(key)
    try {
      return await run()
    } finally {
      sending.current.delete(key)
    }
  }

  return {
    outcomes,
    conflicts,
    queue,
    /** False when the move is not legal or the card already waits. */
    decide(card: ApplicantCard, to: Verdict): boolean {
      if (card.pending || !mayMove(card, to)) return false
      setConflict(card.key, false)
      return store.decide({
        key: card.key,
        label: card.application.name,
        toastLine: (n) => t(`line.${to}`, { n }),
        request: { url: moveUrl(card, to === 'accepted' ? 'accept' : 'reject'), body: {} },
      })
    },
    /** True once the server has put the card back in Waiting. */
    reopen(card: ApplicantCard): Promise<boolean> {
      if (card.pending || !mayMove(card, 'pending')) return Promise.resolve(false)
      return alone(card.key, async () => {
        setConflict(card.key, false)
        const saved = await sendNow(moveUrl(card, 'reopen'))
        if (saved) {
          record(card.key, 'pending', null)
          const message = t('announce.reopened')
          toast({ title: message, type: 'info' })
          announceLast(message)
          workChanged()
        } else {
          forget(card.key)
          const message = t('announce.notSaved')
          toast({ title: message, type: 'error' })
          announceLast(message)
        }
        router.refresh()
        return !!saved
      })
    },
    resend(card: ApplicantCard) {
      return alone(card.key, async () => {
        const saved = await sendNow(moveUrl(card, 'resend'))
        if (saved) {
          const email = emailOf(saved.result)
          record(card.key, card.decision, email)
          announce(t(`announce.${EMAIL_WORDS[email]}`))
        } else {
          forget(card.key)
          const message = t('announce.emailFailed')
          toast({ title: message, type: 'error' })
          announce(message)
        }
        router.refresh()
        return !!saved
      })
    },
    undo: (key: string) => store.undo(key),
    retry: (key: string) => store.retry(key),
    /** A countdown stands still while the pointer or focus is on its card. */
    hold(key: string, cause: Attention, on: boolean) {
      if (on) store.pause(key, PAUSE_CAUSE[cause])
      else store.resume(key, PAUSE_CAUSE[cause])
    },
  }
}
