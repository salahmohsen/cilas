import type {
  Access,
  CollectionBeforeChangeHook,
  CollectionConfig,
  PayloadHandler,
  Where,
} from 'payload'

import { nobody } from '@/access'
import { REACTION_KINDS, REACTION_LABELS, isReactionKind } from '@/lib/space-reactions'
import { discussableWhere } from '@/portal/applicants/discussion'

/** Reactions on the comments of the threads the account may read. */
const reactionsOnReadableApplicantComments: Access = ({ req }) =>
  discussableWhere(req, 'comment.choice')

/** A reaction on a comment the account may read and that is not deleted. */
const reactionsOnLiveReadableApplicantComments: Access = async ({ req, data }) => {
  const comment: unknown = data?.comment
  if (!req.user || typeof comment !== 'number') return false
  const { totalDocs } = await req.payload.count({
    collection: 'applicant-comments',
    where: { and: [{ id: { equals: comment } }, { deleted_at: { exists: false } }] },
    overrideAccess: false,
    user: req.user,
    req,
  })
  return totalDocs > 0
}

/** The account's own reactions, while it may still read the comment. */
const ownReadableApplicantCommentReactions: Access = async ({ req }) => {
  const readable = await discussableWhere(req, 'comment.choice')
  if (!req.user || readable === false) return false
  const own: Where = { account: { equals: req.user.id } }
  return readable === true ? own : { and: [own, readable] }
}

/** The server sets the account: nobody reacts as another. */
const stampAccount: CollectionBeforeChangeHook = ({ data, operation, req }) =>
  operation === 'create' && req.user ? { ...data, account: req.user.id } : data

/**
 * `POST /api/applicant-comment-reactions/toggle` with `{ comment, reaction, on }`: adds or
 * takes back the account's reaction. Sending the same state again changes nothing.
 */
export const toggleReaction: PayloadHandler = async (req) => {
  if (!req.user) return Response.json({ error: 'Sign in first.' }, { status: 401 })
  const body = (await req.json?.().catch(() => null)) as {
    comment?: unknown
    reaction?: unknown
    on?: unknown
  } | null
  const comment = Number(body?.comment)
  const reaction = String(body?.reaction)
  if (!Number.isInteger(comment) || !isReactionKind(reaction) || typeof body?.on !== 'boolean')
    return Response.json({ error: 'Send a comment, a reaction and on.' }, { status: 400 })
  const asUser = { overrideAccess: false, user: req.user, req } as const
  const mine: Where = {
    and: [
      { comment: { equals: comment } },
      { account: { equals: req.user.id } },
      { reaction: { equals: reaction } },
    ],
  }
  const held = async () =>
    (await req.payload.count({ collection: 'applicant-comment-reactions', where: mine, ...asUser }))
      .totalDocs > 0
  if (!body.on)
    await req.payload.delete({ collection: 'applicant-comment-reactions', where: mine, ...asUser })
  else if (!(await held()))
    await req.payload
      .create({
        collection: 'applicant-comment-reactions',
        data: { comment, reaction, account: req.user.id },
        ...asUser,
      })
      // Two requests at once: the unique index keeps one row, and both get what they asked for.
      .catch(async (error: unknown) => {
        if (!(await held())) throw error
      })
  return Response.json({ comment, reaction, on: body.on })
}

/**
 * One row per account, comment and reaction: the space reactions, on the applicants
 * board's discussion. They go with the comment and with the account (foreign keys),
 * and the erase of a comment takes them (`applicant-comments`).
 */
export const ApplicantCommentReactions: CollectionConfig = {
  slug: 'applicant-comment-reactions',
  admin: { hidden: true },
  access: {
    read: reactionsOnReadableApplicantComments,
    create: reactionsOnLiveReadableApplicantComments,
    update: nobody,
    delete: ownReadableApplicantCommentReactions,
  },
  endpoints: [{ path: '/toggle', method: 'post', handler: toggleReaction }],
  hooks: { beforeChange: [stampAccount] },
  indexes: [{ fields: ['comment', 'account', 'reaction'], unique: true }],
  fields: [
    {
      name: 'comment',
      type: 'relationship',
      relationTo: 'applicant-comments',
      required: true,
      index: true,
      access: { update: nobody },
    },
    {
      name: 'account',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      index: true,
      access: { update: nobody },
    },
    {
      name: 'reaction',
      type: 'select',
      required: true,
      options: REACTION_KINDS.map((value) => ({ value, label: REACTION_LABELS[value] })),
      access: { update: nobody },
    },
  ],
}
