/**
 * Who may discuss one application, and the comment thread as the panel reads it. An admin
 * discusses every application. A Fellow discusses those with a choice of a course they teach.
 * No 'server-only': the `applicant-comments` collection imports this, and scripts load it.
 */
import type { PayloadHandler, PayloadRequest, Where } from 'payload'

import { ADMIN_ROLES, isAdminUser, isFellowUser, ownsViaFellows, personOf } from '@/access'
import type { Locale } from '@/i18n/routing'
import { personAvatarSeed } from '@/lib/avatar'
import { relId, relIds } from '@/lib/relation'
import { peopleRows } from '@/lib/space-members'
import type { User } from '@/payload-types'

export type DiscussionPerson = {
  /** The account's id. */
  id: number
  /** Null for an account with no person profile. */
  name: string | null
  photo: string | null
  fallbackSeed: string
  /** May be mentioned: an admin, or a Fellow of one of the application's courses. */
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
}

export type Discussion = {
  me: number
  people: DiscussionPerson[]
  comments: DiscussionComment[]
}

/** The applications the account may discuss: `true` for every one. */
export const discussableApplications = async (req: PayloadRequest): Promise<true | number[]> => {
  if (isAdminUser(req.user)) return true
  const owned = req.user && isFellowUser(req.user) ? ownsViaFellows(req.user as User) : false
  if (!owned) return []
  const { docs: courses } = await req.payload.find({
    collection: 'courses',
    where: owned,
    select: {},
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  if (courses.length === 0) return []
  const { docs } = await req.payload.find({
    collection: 'form-submissions',
    where: { 'choices.course': { in: courses.map((course) => course.id) } },
    select: {},
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  return docs.map((submission) => submission.id)
}

export const mayDiscuss = async (req: PayloadRequest, application: number) => {
  const found = await discussableApplications(req)
  return found === true || found.includes(application)
}

/** The accounts of every admin and of the Fellows who teach a course the application names. */
export const participantsOf = async (
  req: PayloadRequest,
  application: number,
): Promise<{ id: number; person: number | null }[]> => {
  const submission = await req.payload.findByID({
    collection: 'form-submissions',
    id: application,
    select: { choices: { course: true } },
    depth: 0,
    disableErrors: true,
    overrideAccess: true,
    req,
  })
  if (!submission) return []
  const courseIds = (submission.choices ?? []).flatMap((choice) => relId(choice.course) ?? [])
  const { docs: courses } = courseIds.length
    ? await req.payload.find({
        collection: 'courses',
        where: { id: { in: courseIds } },
        select: { fellows: true },
        depth: 0,
        pagination: false,
        overrideAccess: true,
        req,
      })
    : { docs: [] }
  const fellows = courses.flatMap((course) => relIds(course.fellows))
  const admins: Where = { roles: { in: [...ADMIN_ROLES] } }
  const teaching: Where = { and: [{ roles: { in: ['fellow'] } }, { person: { in: fellows } }] }
  const { docs } = await req.payload.find({
    collection: 'users',
    where: fellows.length ? { or: [admins, teaching] } : admins,
    select: { person: true },
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  return docs.map((account) => ({ id: account.id, person: personOf(account) }))
}

/**
 * The thread of one application, with the names and photos of the people in it and of those
 * who may be mentioned. Never an email address: a Fellow reads this.
 */
export const discussionOf = async (
  req: PayloadRequest,
  application: number,
  locale: Locale,
): Promise<Discussion> => {
  const [{ docs }, participants] = await Promise.all([
    req.payload.find({
      collection: 'applicant-comments',
      where: { application: { equals: application } },
      sort: ['createdAt', 'id'],
      depth: 0,
      pagination: false,
      overrideAccess: false,
      user: req.user,
      req,
    }),
    participantsOf(req, application),
  ])
  const comments: DiscussionComment[] = docs.map((doc) => ({
    id: doc.id,
    parent: relId(doc.parent) ?? null,
    author: relId(doc.author) ?? null,
    body: doc.body,
    mentions: relIds(doc.mentions),
    createdAt: doc.createdAt,
    edited: Boolean(doc.edited_at),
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
        select: { person: true },
        depth: 0,
        pagination: false,
        overrideAccess: true,
        req,
      })
    : { docs: [] }
  const accounts = [
    ...participants,
    ...others.map((account) => ({ id: account.id, person: personOf(account) })),
  ]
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
    people: accounts.map(({ id, person }) => {
      const row = person === null ? undefined : people.get(person)
      return {
        id,
        name: row?.name || null,
        photo: row?.photo?.url ?? null,
        fallbackSeed: person === null ? `account-${id}` : personAvatarSeed(person),
        mentionable: mentionable.has(id),
      }
    }),
  }
}

/** `GET /api/applicant-comments/thread?application=<id>&locale=<en|ar>`. */
export const discussionEndpoint: PayloadHandler = async (req) => {
  if (!req.user) return Response.json({ error: 'Sign in first.' }, { status: 401 })
  const application = Number(req.searchParams.get('application'))
  // One answer for "no such application" and "not yours", so an id tells nothing.
  if (!Number.isInteger(application) || !(await mayDiscuss(req, application)))
    return Response.json({ error: 'Not found.' }, { status: 404 })
  const locale = req.searchParams.get('locale') === 'ar' ? 'ar' : 'en'
  return Response.json(await discussionOf(req, application, locale), {
    headers: { 'Cache-Control': 'private, no-store' },
  })
}
