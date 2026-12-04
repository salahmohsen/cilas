import type {
  Access,
  CollectionAfterChangeHook,
  CollectionBeforeChangeHook,
  CollectionConfig,
  Where,
} from 'payload'

import { nobody, personOf } from '@/access'
import { applicantsHref } from '@/lib/document-href'
import { MESSAGE_MAX_LENGTH } from '@/lib/message-length'
import { actorOf, notify } from '@/lib/notify'
import { relId, relIds } from '@/lib/relation'
import {
  discussableApplications,
  discussionEndpoint,
  mayDiscuss,
  participantsOf,
} from '@/portal/applicants/discussion'

/** A `Subject.key` of the applicants board: one course or one programme of the application. */
const CHOICE = /^(course|programme):\d+$/

/** Every comment for an admin; for a Fellow, those on the applications of their courses. */
const applicantCommentReaders: Access = async ({ req }) => {
  const found = await discussableApplications(req)
  if (found === true) return true
  return found.length ? { application: { in: found } } : false
}

/** An admin, or a Fellow of a course the named application chose. */
const applicantCommentWriters: Access = async ({ req, data }) => {
  const application = relId(data?.application)
  return typeof application === 'number' && (await mayDiscuss(req, application))
}

/** The author's own comments, while they may still read the application's thread. */
const ownReadableApplicantComments: Access = async ({ req }) => {
  const found = await discussableApplications(req)
  if (!req.user || (found !== true && !found.length)) return false
  const own: Where = { author: { equals: req.user.id } }
  return found === true ? own : { and: [own, { application: { in: found } }] }
}

/**
 * The server sets the author and the edit time. A mention of an account that may not read
 * the thread is dropped, and so is a parent from another application.
 */
const stampComment: CollectionBeforeChangeHook = async ({ data, originalDoc, operation, req }) => {
  const application = relId(data.application ?? originalDoc?.application) as number
  if (operation === 'create') {
    if (req.user) data.author = req.user.id
    data.edited_at = null
    const parent = relId(data.parent)
    if (typeof parent === 'number') {
      const found = await req.payload.findByID({
        collection: 'applicant-comments',
        id: parent,
        depth: 0,
        select: { application: true },
        disableErrors: true,
        overrideAccess: true,
        req,
      })
      if (relId(found?.application) !== application) data.parent = null
    }
  } else {
    data.edited_at =
      data.body !== undefined && data.body !== originalDoc?.body
        ? new Date().toISOString()
        : originalDoc?.edited_at
  }
  if (data.mentions !== undefined) {
    const may = new Set((await participantsOf(req, application)).map(({ id }) => id))
    data.mentions = relIds(data.mentions).filter((id) => may.has(id))
  }
  return data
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
 * What admins and the Fellows of an application's courses say to each other about the
 * applicant (the applicants board's panel). Never public, never shown to the applicant.
 */
export const ApplicantComments: CollectionConfig = {
  slug: 'applicant-comments',
  admin: { hidden: true },
  access: {
    read: applicantCommentReaders,
    create: applicantCommentWriters,
    update: ownReadableApplicantComments,
    delete: ownReadableApplicantComments,
  },
  endpoints: [{ path: '/thread', method: 'get', handler: discussionEndpoint }],
  hooks: { beforeChange: [stampComment], afterChange: [notifyMentioned] },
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
      // The card the comment was written on, for the mention's link.
      name: 'choice',
      type: 'text',
      validate: (value: unknown) => !value || CHOICE.test(String(value)) || 'Not a choice.',
      access: { update: nobody },
    },
    // Not required: a deleted account leaves its comments, with no author.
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
    { name: 'body', type: 'textarea', required: true, maxLength: MESSAGE_MAX_LENGTH },
    { name: 'mentions', type: 'relationship', relationTo: 'users', hasMany: true },
    { name: 'edited_at', type: 'date', access: { create: nobody, update: nobody } },
  ],
}
