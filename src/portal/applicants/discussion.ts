/**
 * Who may discuss one choice of an application, and its comment thread as the panel reads it.
 * Each choice (`Subject.key`: one course, or the programme) has its own thread. An admin
 * discusses every choice. A Fellow discusses the choices of the courses they teach.
 * No 'server-only': the `applicant-comments` collection imports this, and scripts load it.
 */
import type { PayloadHandler, PayloadRequest, Where } from 'payload'

import { ADMIN_ROLES, isAdminUser, isFellowUser, ownsViaFellows, personOf } from '@/access'
import type { Locale } from '@/i18n/routing'
import { personAvatarSeed } from '@/lib/avatar'
import { relId, relIds } from '@/lib/relation'
import { peopleRows, profileOf, type PersonProfile } from '@/lib/space-members'
import type { ReactionCounts, ReactionKind } from '@/lib/space-reactions'
import type { User } from '@/payload-types'

import { subjectKey } from './model'

export type DiscussionPerson = {
  /** The account's id. */
  id: number
  /** The person card, as in a space; null for an account with no person profile. */
  profile: PersonProfile | null
  /** The card's role: the CILAS team (an admin) or a Fellow. */
  role: 'team' | 'fellow' | null
  fallbackSeed: string
  /** May be mentioned: an admin, or a Fellow of the thread's course. */
  mentionable: boolean
}

export type DiscussionComment = {
  id: number
  parent: number | null
  author: number | null
  body: string
  mentions: number[]
  createdAt: string
  edited: boolean
  /** Deleted, and kept for its replies: it has no author and no text. */
  deleted: boolean
  reactions: { counts: ReactionCounts; mine: ReactionKind[] }
}

export type Discussion = {
  me: number
  people: DiscussionPerson[]
  comments: DiscussionComment[]
}

/** The choices whose thread the account may discuss: `true` for every one. */
export const discussableChoices = async (req: PayloadRequest): Promise<true | string[]> => {
  if (isAdminUser(req.user)) return true
  const owned = req.user && isFellowUser(req.user) ? ownsViaFellows(req.user as User) : false
  if (!owned) return []
  const { docs } = await req.payload.find({
    collection: 'courses',
    where: owned,
    select: {},
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  return docs.map((course) => subjectKey('course', course.id))
}

/**
 * The rows about the choices the account may discuss, with `path` the row's choice: every
 * row for an admin, none for one who discusses no choice.
 */
export const discussableWhere = async (
  req: PayloadRequest,
  path: 'choice' | 'comment.choice',
): Promise<boolean | Where> => {
  const mine = await discussableChoices(req)
  if (mine === true) return true
  return mine.length ? { [path]: { in: mine } } : false
}

/** The choices the application names: its courses, and the programme it applies to. */
const choicesOf = async (req: PayloadRequest, application: number): Promise<string[]> => {
  const submission = await req.payload.findByID({
    collection: 'form-submissions',
    id: application,
    select: { choices: { course: true }, target: true },
    depth: 0,
    disableErrors: true,
    overrideAccess: true,
    req,
  })
  if (!submission) return []
  const courses = (submission.choices ?? []).flatMap((choice) => {
    const id = relId(choice.course)
    return typeof id === 'number' ? subjectKey('course', id) : []
  })
  const { target } = submission
  return target?.relationTo === 'programmes'
    ? [...courses, subjectKey('programme', relId(target.value) as number)]
    : courses
}

/** The application names the choice, and the account may discuss it. */
export const mayDiscuss = async (req: PayloadRequest, application: number, choice: string) => {
  const mine = await discussableChoices(req)
  return (
    (mine === true || mine.includes(choice)) && (await choicesOf(req, application)).includes(choice)
  )
}

type Account = { id: number; person: number | null; role: DiscussionPerson['role'] }

const accountOf = (account: Pick<User, 'id' | 'person' | 'roles'>): Account => ({
  id: account.id,
  person: personOf(account),
  role: isAdminUser(account) ? 'team' : isFellowUser(account) ? 'fellow' : null,
})

/** The accounts of every admin and of the Fellows who teach the choice's course. */
export const participantsOf = async (req: PayloadRequest, choice: string): Promise<Account[]> => {
  const [kind, id] = choice.split(':')
  const course =
    kind === 'course'
      ? await req.payload.findByID({
          collection: 'courses',
          id: Number(id),
          select: { fellows: true },
          depth: 0,
          disableErrors: true,
          overrideAccess: true,
          req,
        })
      : null
  const fellows = relIds(course?.fellows)
  const admins: Where = { roles: { in: [...ADMIN_ROLES] } }
  const teaching: Where = { and: [{ roles: { in: ['fellow'] } }, { person: { in: fellows } }] }
  const { docs } = await req.payload.find({
    collection: 'users',
    where: fellows.length ? { or: [admins, teaching] } : admins,
    select: { person: true, roles: true },
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  return docs.map(accountOf)
}

/**
 * The thread of one choice, with the names and photos of the people in it and of those
 * who may be mentioned. Never an email address: a Fellow reads this.
 */
export const discussionOf = async (
  req: PayloadRequest,
  application: number,
  choice: string,
  locale: Locale,
): Promise<Discussion> => {
  const [{ docs }, participants] = await Promise.all([
    req.payload.find({
      collection: 'applicant-comments',
      where: { and: [{ application: { equals: application } }, { choice: { equals: choice } }] },
      sort: ['createdAt', 'id'],
      depth: 0,
      pagination: false,
      overrideAccess: false,
      user: req.user,
      req,
    }),
    participantsOf(req, choice),
  ])
  const { docs: reactions } = docs.length
    ? await req.payload.find({
        collection: 'applicant-comment-reactions',
        where: { comment: { in: docs.map(({ id }) => id) } },
        select: { comment: true, account: true, reaction: true },
        depth: 0,
        pagination: false,
        overrideAccess: false,
        user: req.user,
        req,
      })
    : { docs: [] }
  const reactionsOf = (comment: number): DiscussionComment['reactions'] => {
    const on = reactions.filter((row) => relId(row.comment) === comment)
    const counts: ReactionCounts = {}
    for (const { reaction } of on) counts[reaction] = (counts[reaction] ?? 0) + 1
    const mine = on.filter((row) => relId(row.account) === req.user!.id)
    return { counts, mine: mine.map(({ reaction }) => reaction) }
  }
  const comments: DiscussionComment[] = docs.map((doc) => ({
    id: doc.id,
    parent: relId(doc.parent) ?? null,
    author: relId(doc.author) ?? null,
    body: doc.body ?? '',
    mentions: relIds(doc.mentions),
    createdAt: doc.createdAt,
    edited: Boolean(doc.edited_at),
    deleted: Boolean(doc.deleted_at),
    reactions: reactionsOf(doc.id),
  }))
  // A former Fellow or admin stays named on what they wrote.
  const mentionable = new Set(participants.map(({ id }) => id))
  const former = [
    ...new Set(comments.flatMap(({ author, mentions }) => [author ?? [], mentions].flat())),
  ].filter((id) => !mentionable.has(id))
  const { docs: others } = former.length
    ? await req.payload.find({
        collection: 'users',
        where: { id: { in: former } },
        select: { person: true, roles: true },
        depth: 0,
        pagination: false,
        overrideAccess: true,
        req,
      })
    : { docs: [] }
  const accounts = [...participants, ...others.map(accountOf)]
  const people = new Map(
    (
      await peopleRows(
        req.payload,
        accounts.flatMap(({ person }) => person ?? []),
        locale,
      )
    ).map((row) => [row.id, row]),
  )
  return {
    me: req.user!.id as number,
    comments,
    people: accounts.map(({ id, person, role }) => {
      const row = person === null ? undefined : people.get(person)
      return {
        id,
        profile: row?.name ? profileOf(row, locale) : null,
        role,
        fallbackSeed: person === null ? `account-${id}` : personAvatarSeed(person),
        mentionable: mentionable.has(id),
      }
    }),
  }
}

/** `GET /api/applicant-comments/thread?application=<id>&choice=<Subject.key>&locale=<en|ar>`. */
export const discussionEndpoint: PayloadHandler = async (req) => {
  if (!req.user) return Response.json({ error: 'Sign in first.' }, { status: 401 })
  const application = Number(req.searchParams.get('application'))
  const choice = req.searchParams.get('choice') ?? ''
  // One answer for "no such thread" and "not yours", so an id tells nothing.
  if (!Number.isInteger(application) || !(await mayDiscuss(req, application, choice)))
    return Response.json({ error: 'Not found.' }, { status: 404 })
  const locale = req.searchParams.get('locale') === 'ar' ? 'ar' : 'en'
  return Response.json(await discussionOf(req, application, choice, locale), {
    headers: { 'Cache-Control': 'private, no-store' },
  })
}
