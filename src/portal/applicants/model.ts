/**
 * The rules of the applicants board, with no React: one card per course choice and per
 * programme application, the lanes, the legal moves (spec, Applicants board), the
 * filters, the decision addresses and where focus goes.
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

/** What a card is about: one course of an application, or a programme application as a whole. */
export type Subject = {
  /** `course:12` or `programme:3`: a course and a programme may share an id. */
  key: string
  kind: 'course' | 'programme'
  id: number
  title: string
}

export const subjectKey = (kind: Subject['kind'], id: number) => `${kind}:${id}`

type Movable = { subject: Pick<Subject, 'kind'>; decision: ChoiceDecision }

/** An accepted programme application has a membership, so it does not reopen here. */
export const holdsMembership = ({ subject, decision }: Movable) =>
  subject.kind === 'programme' && decision === 'accepted'

export const movesFrom = (card: Movable): readonly ChoiceDecision[] =>
  holdsMembership(card) ? [] : LEGAL_MOVES[card.decision]
export const mayMove = (card: Movable, to: ChoiceDecision) => movesFrom(card).includes(to)

/** `decided`: the server saved the decision and says nothing about an email. */
export type EmailState = 'sent' | 'failed' | 'decided'

/** What the answer to a decision or a resend says about the email. */
export const emailOf = (result: unknown): EmailState => {
  const emailed = (result as { emailed?: boolean | null } | null | undefined)?.emailed
  return emailed === true ? 'sent' : emailed === false ? 'failed' : 'decided'
}

/** What the reader changed on this page. `order` puts the latest change on top of its lane. */
export type Outcome = { decision: ChoiceDecision; email: EmailState | null; order: number }

/** A decision inside its undo window, or on its way. */
export type Waiting = { to: Verdict; state: 'pending' | 'paused' | 'committing' | 'failed' }

export type ApplicantCard = {
  key: string
  application: Applicant
  subject: Subject
  /** The course choice, with its cycle and money. Null for a programme application. */
  choice: Choice | null
  decision: ChoiceDecision
  email: EmailState | null
  /** Another admin decided this first, so the reader's decision was not saved. */
  conflict: boolean
  pending: Waiting | null
  /** Zero until the reader changes the card. A higher number is a later change. */
  order: number
  /** The place in the undo queue, from one. Zero when the card does not wait. */
  queued: number
}

/** Every key of a card starts so: the pending store holds other pages' items too. */
const KEY_PREFIX = 'applicant:'
export const isCardKey = (key: string) => key.startsWith(KEY_PREFIX)
export const cardKey = (application: number, course: number | 'programme') =>
  `${KEY_PREFIX}${application}:${course}`

export type ServerMove = 'accept' | 'reject' | 'reopen' | 'resend'

/** The endpoint of one move on a card: the course's, or the whole programme application's. */
export const moveUrl = ({ application, subject }: ApplicantCard, move: ServerMove) =>
  `/api/form-submissions/${application.id}${
    subject.kind === 'course' ? `/courses/${subject.id}` : ''
  }/${move}`

/** The verdict a pending decision holds, read from its address: the body is empty. */
export const verdictOf = (url: string): Verdict =>
  url.endsWith('/accept') ? 'accepted' : 'rejected'

export const amountOf = (choice: Choice) => ('amount' in choice ? (choice.amount ?? null) : null)
export const needsReduction = (choice: Choice) =>
  'need_reduction' in choice && choice.need_reduction === true

type Source = Pick<
  ApplicantCard,
  'key' | 'application' | 'subject' | 'choice' | 'decision' | 'email'
>

const sourcesOf = (application: Applicant, admin: boolean): Source[] => {
  const courses = application.choices.map((choice): Source => ({
    key: cardKey(application.id, choice.course),
    application,
    subject: {
      key: subjectKey('course', choice.course),
      kind: 'course',
      id: choice.course,
      title: choice.title,
    },
    choice,
    decision: choice.decision,
    email: choice.emailFailed ? 'failed' : null,
  }))
  const { programme } = application
  // Only an admin reads programme applications.
  if (!admin || !programme) return courses
  return [
    ...courses,
    {
      key: cardKey(application.id, 'programme'),
      application,
      subject: {
        key: subjectKey('programme', programme.id),
        kind: 'programme',
        id: programme.id,
        title: programme.title,
      },
      choice: null,
      decision: programme.decision,
      email: programme.emailFailed ? 'failed' : null,
    },
  ]
}

const decisionsIn = (applications: readonly Applicant[]) =>
  new Map(
    applications
      .flatMap((application) => sourcesOf(application, true))
      .map(({ key, decision }) => [key, decision]),
  )

/**
 * The reader's changes that still stand after a refresh. A server verdict that changed to
 * something else is later than the reader's, such as another admin's reopen, so it wins. An
 * unchanged one may be data read before the reader's change was saved.
 */
export function standingOutcomes(
  outcomes: Readonly<Record<string, Outcome>>,
  before: readonly Applicant[],
  after: readonly Applicant[],
): Record<string, Outcome> {
  const was = decisionsIn(before)
  const now = decisionsIn(after)
  return Object.fromEntries(
    Object.entries(outcomes).filter(
      ([key, outcome]) => now.get(key) === was.get(key) || now.get(key) === outcome.decision,
    ),
  )
}

/** What the reader changed laid over what the server said. */
const emailAfter = (source: Source, outcome: Outcome): EmailState | null =>
  // The server may know of a failed email that the answer to a retry did not.
  outcome.email === 'decided' && source.decision === outcome.decision && source.email === 'failed'
    ? 'failed'
    : outcome.email

/**
 * Every course choice and programme application as a card. The data is what the server
 * said, `outcomes` is what the reader changed since, `conflicts` are the cards another
 * admin decided first, and `queue` is what still waits in the pending store.
 */
export function cardsOf(
  applications: readonly Applicant[],
  {
    admin,
    outcomes,
    conflicts,
    queue,
  }: {
    admin: boolean
    outcomes: Readonly<Record<string, Outcome>>
    conflicts: ReadonlySet<string>
    queue: ReadonlyMap<string, Pick<PendingItem, 'state' | 'request' | 'result'>>
  },
): ApplicantCard[] {
  const places = new Map([...queue.keys()].filter(isCardKey).map((key, index) => [key, index + 1]))
  return applications.flatMap((application) =>
    sourcesOf(application, admin).map((source) => {
      const { key } = source
      const outcome = outcomes[key]
      const card: ApplicantCard = {
        ...source,
        decision: outcome?.decision ?? source.decision,
        email: outcome ? emailAfter(source, outcome) : source.email,
        conflict: conflicts.has(key),
        pending: null,
        order: outcome?.order ?? 0,
        queued: 0,
      }
      const item = queue.get(key)
      if (!item || item.state === 'undone') return card
      const to = verdictOf(item.request.url)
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

/** Values inside one filter are alternatives (OR); filters narrow each other (AND). Empty means any. */
export type Filters = {
  query: string
  /** `Subject.key`s: courses and programmes. */
  subjects: readonly string[]
  reductions: readonly ReductionFilter[]
  /** Null when no application names a cycle. */
  cycle: number | null
}

/**
 * A card with a cycle shows under that cycle. A card with none, such as a programme
 * application, shows on the view the board opens on.
 */
export const inCycle = (card: ApplicantCard, cycle: number | null, activeCycle: number | null) => {
  const own = card.choice?.cycle?.id
  return own === undefined ? cycle === activeCycle : own === cycle
}

export function matches(
  card: ApplicantCard,
  { query, subjects, reductions, cycle }: Filters,
  activeCycle: number | null,
) {
  const wanted = query.trim().toLocaleLowerCase()
  return (
    inCycle(card, cycle, activeCycle) &&
    (!subjects.length || subjects.includes(card.subject.key)) &&
    (!reductions.length ||
      (card.choice !== null &&
        reductions.includes(needsReduction(card.choice) ? 'needs' : 'full'))) &&
    (!wanted ||
      [card.application.name, card.application.email].some((value) =>
        value.toLocaleLowerCase().includes(wanted),
      ))
  )
}

/** What a shared address may name. */
export type DeepLink = {
  application: number | null
  /** The `Subject.key`s of its `course` and `programme` filters. */
  subjects: readonly string[]
  /** The `Subject.key` of the open card, when the application has several. */
  choice?: string | null
}

/**
 * Where the board opens for a shared address: the card its panel shows, and the filter
 * and cycle that keep that card in sight. An id that matches no card changes nothing.
 */
export function openingOf(
  cards: readonly ApplicantCard[],
  { application, subjects, choice }: DeepLink,
  activeCycle: number | null,
) {
  const kept = subjects.filter((key) => cards.some((card) => card.subject.key === key))
  const named = cards.filter((card) => kept.includes(card.subject.key))
  const linked = cards.filter((card) => card.application.id === application)
  const open =
    linked.find((card) => card.subject.key === choice) ??
    linked.find((card) => kept.includes(card.subject.key)) ??
    linked[0] ??
    null
  return {
    open: open?.key ?? null,
    subjects: open && !kept.includes(open.subject.key) ? [] : kept,
    cycle: (open ?? named[0])?.choice?.cycle?.id ?? activeCycle,
  }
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
