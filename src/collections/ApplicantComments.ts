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
import { inTransaction } from '@/lib/in-transaction'
import { MESSAGE_MAX_LENGTH } from '@/lib/message-length'
import { actorOf, notify } from '@/lib/notify'
import { relId, relIds } from '@/lib/relation'
import {
  discussableWhere,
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
const applicantCommentReaders: Access = ({ req }) => discussableWhere(req, 'choice')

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
  const readable = await discussableWhere(req, 'choice')
  if (!req.user || readable === false) return false
  const own: Where = { author: { equals: req.user.id } }
  return readable === true ? own : { and: [own, readable] }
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

/** The access rule lets the account act on this one comment. */
const allows = async (rule: Access, req: PayloadRequest, id: number) => {
  const result = await rule({ req, id })
  if (result === false) return false
  // An open rule still needs the comment to exist.
  const { totalDocs } = await req.payload.count({
    collection: 'applicant-comments',
    where: result === true ? { id: { equals: id } } : { and: [{ id: { equals: id } }, result] },
    overrideAccess: true,
    req,
  })
  return totalDocs > 0
}

/**
 * `POST /api/applicant-comments/:id/remove`: a comment with replies stays as an empty
 * line, one without is deleted, in one transaction with its hooks. The collection's
 * own rules decide who may: one who may not read the comment gets the answer of a
 * made-up id, and a reader who is not its author gets 403.
 */
export const removeComment: PayloadHandler = async (req) => {
  if (!req.user) return Response.json({ error: 'Sign in first.' }, { status: 401 })
  const id = Number(req.routeParams?.id)
  if (!Number.isInteger(id) || !(await allows(applicantCommentReaders, req, id)))
    return Response.json({ error: 'Not found.' }, { status: 404 })
  if (!(await allows(ownReadableApplicantComments, req, id)))
    return Response.json({ error: 'Only the author removes a comment.' }, { status: 403 })
  const asUser = {
    collection: 'applicant-comments' as const,
    id,
    depth: 0,
    overrideAccess: false,
    user: req.user,
    req,
  }
  await inTransaction(req, async () => {
    if (await repliesTo(req, id))
      await req.payload.update({ ...asUser, data: {}, context: { [ERASE]: true } })
    else await req.payload.delete(asUser)
  })
  return Response.json({ id })
}

type Thread = { application: number; choice: string }

const threadOf = (doc: Record<string, unknown>): Thread => ({
  application: relId(doc.application as number) as number,
  choice: doc.choice as string,
})

/**
 * A mention note opens the thread, not the comment, so it stays while a comment there
 * still mentions the account. A push already sent stays sent.
 */
const withdrawMentionNotes = async (req: PayloadRequest, thread: Thread, accounts: number[]) => {
  if (accounts.length === 0) return
  const { docs } = await req.payload.find({
    collection: 'applicant-comments',
    where: {
      application: { equals: thread.application },
      choice: { equals: thread.choice },
      mentions: { in: accounts },
    },
    select: { mentions: true },
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  const still = new Set(docs.flatMap((comment) => relIds(comment.mentions)))
  const unmentioned = accounts.filter((id) => !still.has(id))
  if (unmentioned.length === 0) return
  await req.payload.delete({
    collection: 'notifications',
    where: {
      recipient: { in: unmentioned },
      kind: { equals: 'mention' },
      link: { equals: applicantsHref(thread) },
    },
    overrideAccess: true,
    req,
  })
}

/** An edit or a removal that drops a mention takes its note back. */
const withdrawDroppedMentions: CollectionAfterChangeHook = async ({ doc, previousDoc, req }) => {
  const after = new Set(relIds(doc.mentions))
  const dropped = relIds(previousDoc?.mentions).filter((id) => !after.has(id))
  await withdrawMentionNotes(req, threadOf(doc), dropped)
  return doc
}

/** An emptied comment keeps no reactions; a deleted one loses them with its row (foreign key). */
const dropReactionsOfErased: CollectionAfterChangeHook = async ({ doc, previousDoc, req }) => {
  if (!doc.deleted_at || previousDoc?.deleted_at) return doc
  await req.payload.delete({
    collection: 'applicant-comment-reactions',
    where: { comment: { equals: doc.id } },
    overrideAccess: true,
    req,
  })
  return doc
}

const withdrawDeletedMentions: CollectionAfterDeleteHook = async ({ doc, req }) => {
  await withdrawMentionNotes(req, threadOf(doc), relIds(doc.mentions))
}

/** A newly mentioned account gets one Inbox update that opens the applicant. */
const notifyMentioned: CollectionAfterChangeHook = async ({ doc, previousDoc, req }) => {
  const before = new Set(relIds(previousDoc?.mentions))
  const added = relIds(doc.mentions).filter((id) => !before.has(id) && id !== req.user?.id)
  if (added.length === 0) return doc
  const { application } = threadOf(doc)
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
    afterChange: [notifyMentioned, withdrawDroppedMentions, dropReactionsOfErased],
    beforeDelete: [keepAnsweredComments],
    afterDelete: [withdrawDeletedMentions, dropEmptiedComment],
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
      // Text that is not only spaces, until the comment is deleted.
      validate: (value, options) =>
        (options.siblingData as { deleted_at?: string | null }).deleted_at || value?.trim()
          ? textarea(value, { ...options, required: false })
          : 'Write a comment.',
    },
    { name: 'mentions', type: 'relationship', relationTo: 'users', hasMany: true },
    { name: 'edited_at', type: 'date', access: { create: nobody, update: nobody } },
    // Set on a deleted comment that has replies: an empty line that holds them.
    { name: 'deleted_at', type: 'date', access: { create: nobody, update: nobody } },
  ],
}
