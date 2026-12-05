import {
  APIError,
  type Access,
  type CollectionAfterChangeHook,
  type CollectionAfterDeleteHook,
  type CollectionBeforeChangeHook,
  type CollectionBeforeDeleteHook,
  type CollectionConfig,
  type PayloadHandler,
  type PayloadRequest,
  type Where,
} from 'payload'
import { textarea } from 'payload/shared'

import { nobody, personOf } from '@/access'
import { applicantsHref } from '@/lib/document-href'
import { MESSAGE_MAX_LENGTH } from '@/lib/message-length'
import { actorOf, notify } from '@/lib/notify'
import { relId, relIds } from '@/lib/relation'
import {
  discussableChoices,
  discussionEndpoint,
  mayDiscuss,
  participantsOf,
} from '@/portal/applicants/discussion'

/** A `Subject.key` of the applicants board: one course or one programme of the application. */
const CHOICE = /^(course|programme):\d+$/

/** The request context that turns an update into the removal of a comment's content. */
const ERASE = 'eraseApplicantComment'

const repliesTo = async (req: PayloadRequest, comment: number | string) =>
  (
    await req.payload.count({
      collection: 'applicant-comments',
      where: { parent: { equals: comment } },
      overrideAccess: true,
      req,
    })
  ).totalDocs

/** Every comment for an admin; for a Fellow, those on the choices of their courses. */
const applicantCommentReaders: Access = async ({ req }) => {
  const mine = await discussableChoices(req)
  if (mine === true) return true
  return mine.length ? { choice: { in: mine } } : false
}

/** An admin, or a Fellow of the named course. The application must name the choice. */
const applicantCommentWriters: Access = async ({ req, data }) => {
  const application = relId(data?.application)
  const choice: unknown = data?.choice
  return (
    typeof application === 'number' &&
    typeof choice === 'string' &&
    (await mayDiscuss(req, application, choice))
  )
}

/** The author's own comments, while they may still read the choice's thread. */
const ownReadableApplicantComments: Access = async ({ req }) => {
  const mine = await discussableChoices(req)
  if (!req.user || (mine !== true && !mine.length)) return false
  const own: Where = { author: { equals: req.user.id } }
  return mine === true ? own : { and: [own, { choice: { in: mine } }] }
}

/**
 * The server sets the author and the edit time. A mention of an account that may not read
 * the thread is dropped. A reply to a comment that is deleted, gone or of another thread is
 * refused. A removal leaves nothing of what was written, nor of who wrote it.
 */
const stampComment: CollectionBeforeChangeHook = async ({ data, originalDoc, operation, req }) => {
  const choice = (data.choice ?? originalDoc?.choice) as string
  if (req.context[ERASE])
    return {
      ...data,
      author: null,
      body: null,
      mentions: [],
      edited_at: null,
      deleted_at: new Date().toISOString(),
    }
  if (operation === 'create') {
    if (req.user) data.author = req.user.id
    data.edited_at = null
    data.deleted_at = null
    const parent = relId(data.parent)
    if (typeof parent === 'number') {
      const found = await req.payload.findByID({
        collection: 'applicant-comments',
        id: parent,
        depth: 0,
        select: { application: true, choice: true, deleted_at: true },
        disableErrors: true,
        overrideAccess: true,
        req,
      })
      const answerable =
        found &&
        !found.deleted_at &&
        relId(found.application) === relId(data.application) &&
        found.choice === choice
      if (!answerable) throw new APIError('The comment you reply to is not there.', 400)
    }
  } else {
    data.edited_at =
      data.body !== undefined && data.body !== originalDoc?.body
        ? new Date().toISOString()
        : originalDoc?.edited_at
  }
  if (data.mentions !== undefined) {
    const may = new Set((await participantsOf(req, choice)).map(({ id }) => id))
    data.mentions = relIds(data.mentions).filter((id) => may.has(id))
  }
  return data
}

/** A comment with replies is never deleted: `/:id/remove` empties it in place. */
const keepAnsweredComments: CollectionBeforeDeleteHook = async ({ id, req }) => {
  if (await repliesTo(req, id)) throw new APIError('This comment has replies.', 409)
}

/** An emptied comment goes with its last reply. */
const dropEmptiedComment: CollectionAfterDeleteHook = async ({ doc, req }) => {
  const parent = relId(doc.parent)
  if (typeof parent !== 'number') return
  const found = await req.payload.findByID({
    collection: 'applicant-comments',
    id: parent,
    depth: 0,
    select: { deleted_at: true },
    disableErrors: true,
    overrideAccess: true,
    req,
  })
  if (!found?.deleted_at || (await repliesTo(req, parent))) return
  await req.payload.delete({
    collection: 'applicant-comments',
    id: parent,
    overrideAccess: true,
    req,
  })
}

/**
 * `POST /api/applicant-comments/:id/remove`: a comment with replies stays as an empty
 * line, one without is deleted. The collection's own rules decide who may.
 */
export const removeComment: PayloadHandler = async (req) => {
  if (!req.user) return Response.json({ error: 'Sign in first.' }, { status: 401 })
  const id = Number(req.routeParams?.id)
  if (!Number.isInteger(id)) return Response.json({ error: 'Not found.' }, { status: 404 })
  const asUser = {
    collection: 'applicant-comments' as const,
    id,
    depth: 0,
    overrideAccess: false,
    user: req.user,
    req,
  }
  if (await repliesTo(req, id))
    await req.payload.update({ ...asUser, data: {}, context: { [ERASE]: true } })
  else await req.payload.delete(asUser)
  return Response.json({ id })
}

/** A newly mentioned account gets one Inbox update that opens the applicant. */
const notifyMentioned: CollectionAfterChangeHook = async ({ doc, previousDoc, req }) => {
  const before = new Set(relIds(previousDoc?.mentions))
  const added = relIds(doc.mentions).filter((id) => !before.has(id) && id !== req.user?.id)
  if (added.length === 0) return doc
  const application = relId(doc.application) as number
  const [submission, actor] = await Promise.all([
    req.payload.findByID({
      collection: 'form-submissions',
      id: application,
      depth: 0,
      select: { submissionData: true },
      overrideAccess: true,
      req,
    }),
    actorOf(req.payload, personOf(req.user)),
  ])
  const applicant = submission.submissionData?.find(({ field }) => field === 'name')?.value
  await notify(
    req.payload,
    added,
    {
      kind: 'mention',
      description: `${actor?.name ?? 'Someone'} mentioned you on the application of ${applicant || 'an applicant'}`,
      link: applicantsHref({ application, choice: doc.choice }),
      actor,
    },
    req,
  )
  return doc
}

/**
 * What admins and the Fellows of one chosen course say to each other about the applicant
 * (the applicants board's panel). Never public, never shown to the applicant.
 */
export const ApplicantComments: CollectionConfig = {
  slug: 'applicant-comments',
  admin: { hidden: true },
  indexes: [{ fields: ['application', 'choice'] }],
  access: {
    read: applicantCommentReaders,
    create: applicantCommentWriters,
    update: ownReadableApplicantComments,
    delete: ownReadableApplicantComments,
  },
  endpoints: [
    { path: '/thread', method: 'get', handler: discussionEndpoint },
    { path: '/:id/remove', method: 'post', handler: removeComment },
  ],
  hooks: {
    beforeChange: [stampComment],
    afterChange: [notifyMentioned],
    beforeDelete: [keepAnsweredComments],
    afterDelete: [dropEmptiedComment],
  },
  fields: [
    {
      // The comments go with the application (src/lib/foreign-keys.ts).
      name: 'application',
      type: 'relationship',
      relationTo: 'form-submissions',
      required: true,
      index: true,
      access: { update: nobody },
    },
    {
      // The thread: the `Subject.key` of the board card the comment is about.
      name: 'choice',
      type: 'text',
      required: true,
      validate: (value: unknown) => CHOICE.test(String(value)) || 'Not a choice.',
      access: { update: nobody },
    },
    // Not required: a deleted account leaves its comments, and a deleted comment has none.
    {
      name: 'author',
      type: 'relationship',
      relationTo: 'users',
      index: true,
      access: { update: nobody },
    },
    {
      name: 'parent',
      type: 'relationship',
      relationTo: 'applicant-comments',
      access: { update: nobody },
    },
    {
      name: 'body',
      type: 'textarea',
      maxLength: MESSAGE_MAX_LENGTH,
      // Required until the comment is deleted.
      validate: (value, options) =>
        textarea(value, {
          ...options,
          required: !(options.siblingData as { deleted_at?: string | null }).deleted_at,
        }),
    },
    { name: 'mentions', type: 'relationship', relationTo: 'users', hasMany: true },
    { name: 'edited_at', type: 'date', access: { create: nobody, update: nobody } },
    // Set on a deleted comment that has replies: an empty line that holds them.
    { name: 'deleted_at', type: 'date', access: { create: nobody, update: nobody } },
  ],
}
