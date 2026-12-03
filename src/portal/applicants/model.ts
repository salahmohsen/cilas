/**
 * The rules of the applicants board, with no React: one card per course choice, the
 * lanes, the legal moves (spec, Applicants board), the filters and where focus goes.
 */
import type { Applicant } from '@/forms/applicants'
import type { ChoiceDecision } from '@/forms/application-status'
import type { PendingItem } from '@/portal/pending/machine'

export type Choice = Applicant['choices'][number]
export type Verdict = Exclude<ChoiceDecision, 'pending'>

/** The lanes, in reading order. A lane is the decision its cards hold. */
export const LANES = [
  'pending',
  'accepted',
  'rejected',
] as const satisfies readonly ChoiceDecision[]

const LEGAL_MOVES = {
  pending: ['accepted', 'rejected'],
  accepted: ['pending'],
  rejected: ['pending'],
} as const satisfies Record<ChoiceDecision, readonly ChoiceDecision[]>

export const movesFrom = (from: ChoiceDecision): readonly ChoiceDecision[] => LEGAL_MOVES[from]
export const mayMove = (from: ChoiceDecision, to: ChoiceDecision) => movesFrom(from).includes(to)

export type EmailState = 'sent' | 'failed'

/** What the answer to a decision says about the email. Null: none went out, and none failed. */
export const emailOf = (result: unknown): EmailState | null => {
  const emailed = (result as { emailed?: boolean | null } | null | undefined)?.emailed
  return emailed === false ? 'failed' : emailed === null ? null : 'sent'
}

/** What the reader changed on this page. `order` puts the latest change on top of its lane. */
export type Outcome = { decision: ChoiceDecision; email: EmailState | null; order: number }

/** A decision inside its undo window, or on its way. */
export type Waiting = { to: Verdict; state: 'pending' | 'paused' | 'committing' | 'failed' }

export type ApplicantCard = {
  key: string
  application: Applicant
  choice: Choice
  decision: ChoiceDecision
  email: EmailState | null
  pending: Waiting | null
  /** Zero until the reader changes the card. A higher number is a later change. */
  order: number
  /** The place in the undo queue, from one. Zero when the card does not wait. */
  queued: number
}

/** The request a pending decision holds: all the store needs to say where the card goes. */
export type DecisionBody = { to: Verdict }

export const cardKey = (application: number, course: number) => `applicant:${application}:${course}`

export const amountOf = (choice: Choice) => ('amount' in choice ? (choice.amount ?? null) : null)
export const needsReduction = (choice: Choice) =>
  'need_reduction' in choice && choice.need_reduction === true

/**
 * Every course choice as a card. The data is what the server said, `outcomes` is what
 * the reader changed since, and `queue` is what still waits in the pending store.
 */
export function cardsOf(
  applications: readonly Applicant[],
  outcomes: Readonly<Record<string, Outcome>>,
  queue: ReadonlyMap<string, Pick<PendingItem, 'state' | 'request' | 'result'>>,
): ApplicantCard[] {
  const places = new Map([...queue.keys()].map((key, index) => [key, index + 1]))
  return applications.flatMap((application) =>
    application.choices.map((choice) => {
      const key = cardKey(application.id, choice.course)
      const outcome = outcomes[key]
      const card: ApplicantCard = {
        key,
        application,
        choice,
        decision: outcome?.decision ?? choice.decision,
        email: outcome ? outcome.email : choice.emailFailed ? 'failed' : null,
        pending: null,
        order: outcome?.order ?? 0,
        queued: 0,
      }
      const item = queue.get(key)
      if (!item || item.state === 'undone') return card
      const { to } = item.request.body as DecisionBody
      // Sent, and not yet written to `outcomes`: the card must not fall back for a frame.
      if (item.state === 'sent')
        return {
          ...card,
          decision: to,
          email: emailOf(item.result),
          order: Number.MAX_SAFE_INTEGER,
        }
      return { ...card, pending: { to, state: item.state }, queued: places.get(key)! }
    }),
  )
}

/** A wide board shows a waiting card in the lane it goes to; a phone keeps it where it was. */
export const laneOf = (card: ApplicantCard, wide: boolean): ChoiceDecision =>
  wide && card.pending ? card.pending.to : card.decision

/**
 * The order of a lane. On a wide board waiting cards come first, newest on top. Then the
 * cards the reader moved, latest first, then the newest applications.
 */
export const inLaneOrder = (cards: readonly ApplicantCard[], wide: boolean): ApplicantCard[] =>
  [...cards].sort(
    (a, b) =>
      (wide ? b.queued - a.queued : 0) ||
      b.order - a.order ||
      Date.parse(b.application.submitted) - Date.parse(a.application.submitted),
  )

export type ReductionFilter = 'needs' | 'full'

export type Filters = {
  query: string
  course: number | null
  reduction: ReductionFilter | null
  cycle: number
}

export const inCycle = (card: ApplicantCard, cycle: number) => card.choice.cycle?.id === cycle

export function matches(card: ApplicantCard, { query, course, reduction, cycle }: Filters) {
  const wanted = query.trim().toLocaleLowerCase()
  return (
    inCycle(card, cycle) &&
    (course === null || card.choice.course === course) &&
    (reduction === null || needsReduction(card.choice) === (reduction === 'needs')) &&
    (!wanted ||
      [card.application.name, card.application.email].some((value) =>
        value.toLocaleLowerCase().includes(wanted),
      ))
  )
}

/**
 * The card that takes focus when `key` leaves its lane: the next one, else the one
 * before. A card that waits is skipped, because focus on it would stop its timer.
 */
export function nextAfter(lane: readonly ApplicantCard[], key: string): string | null {
  const at = lane.findIndex((card) => card.key === key)
  if (at === -1) return null
  const free = (card: ApplicantCard) => !card.pending && card.key !== key
  return (lane.slice(at + 1).find(free) ?? lane.slice(0, at).reverse().find(free))?.key ?? null
}
