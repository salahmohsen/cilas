import type {
  Access,
  Where,
  CollectionAfterChangeHook,
  CollectionAfterDeleteHook,
  CollectionConfig,
  PayloadRequest,
} from 'payload'

import {
  adminUpdates,
  isAdmin,
  isAdminOrOwn,
  isAdminUser,
  isFellowUser,
  ownsViaFellows,
  throughRelation,
} from '@/access'
import { readCourse } from '@/collections/Courses'
import { activitiesField } from '@/fields/activities'
import { bibliographyField } from '@/fields/bibliography'
import { LOCATION_OPTIONS } from '@/fields/course-options'
import { meetingsField } from '@/fields/meetings'
import { storeCourseDays } from '@/lib/course-days'
import { relId } from '@/lib/relation'
import { LIVE_MAIN } from '@/lib/review-status'
import { revalidateDocument } from '@/lib/revalidate'
import type { Session } from '@/payload-types'

/** Review states in which a proposal is with an admin or was declined (D2). */
const PROPOSAL_HELD = ['submitted', 'rejected'] as const

/**
 * Courses whose sessions their fellows may change: a live course (ADR 0011),
 * or one that is not live and not held. `not_in` drops SQL nulls, so a course
 * with no review status has its own branch.
 */
const SCHEDULE_OPEN: Where = {
  or: [
    LIVE_MAIN,
    { 'review.status': { not_in: [...PROPOSAL_HELD] } },
    { 'review.status': { exists: false } },
  ],
}

/** Admins, and the fellows of the session's course while its schedule is open. */
const editsCourse = isAdminOrOwn(ownsViaFellows, { allow: ['fellow'], while: SCHEDULE_OPEN })

/**
 * Create has no stored session to query, so the course named in the new
 * session is checked here. With no data, Payload is asking whether to show
 * the create button: a fellow may make sessions for the courses they teach.
 */
export const createSession: Access = async (args) => {
  const { req, data } = args
  if (isAdminUser(req.user)) return true
  if (!isFellowUser(req.user)) return false
  const course = relId((data as Partial<Session> | undefined)?.course)
  if (course == null) return true
  const owns = await editsCourse(args)
  if (typeof owns === 'boolean') return owns
  const { totalDocs } = await req.payload.count({
    collection: 'courses',
    where: { and: [{ id: { equals: course } }, owns] },
    overrideAccess: true,
    req,
  })
  return totalDocs > 0
}

const courseIdOf = (session: Partial<Session> | null | undefined): number | null => {
  const id = relId(session?.course)
  return typeof id === 'number' ? id : null
}

/**
 * A session is part of its course on the public site: after a session
 * changes, the course's `first_day` and `last_day` follow its meetings and the
 * course's pages, lists and calendar drop from the cache, as on a course save.
 * Search re-indexes the course from its own plugin (`plugins/typesense`).
 */
const refreshCourse = async (req: PayloadRequest, course: number) => {
  await storeCourseDays(req, course)
  const { slug } = await req.payload.findByID({
    collection: 'courses',
    id: course,
    depth: 0,
    draft: false,
    overrideAccess: true,
    req,
    select: { slug: true },
  })
  revalidateDocument('courses', { slug })
}

/** The course a session is in, and the one it left. */
const refreshCourses: CollectionAfterChangeHook<Session> = async ({ doc, previousDoc, req }) => {
  const courses = new Set([courseIdOf(doc), courseIdOf(previousDoc)])
  for (const course of courses) if (course !== null) await refreshCourse(req, course)
  return doc
}

const refreshCourseAfterDelete: CollectionAfterDeleteHook<Session> = async ({ doc, req }) => {
  const course = courseIdOf(doc)
  if (course !== null) await refreshCourse(req, course)
  return doc
}

/**
 * What is taught in a course, and when (ADR 0011). Each session holds its own
 * meetings; order, dates and the summary come from them (`lib/meetings.ts`).
 * A session is shown and edited as its course is.
 */
export const Sessions: CollectionConfig = {
  slug: 'sessions',
  access: {
    // A published course's sessions are public; a draft's only to its fellows and admins.
    read: throughRelation('course', readCourse),
    readVersions: isAdmin,
    create: createSession,
    update: throughRelation('course', editsCourse),
    delete: throughRelation('course', editsCourse),
  },
  // History, so an admin can see who changed what and restore it. No drafts:
  // a session is public when its course is.
  versions: true,
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'course', 'cancelled'],
  },
  fields: [
    adminUpdates({
      name: 'course',
      type: 'relationship',
      relationTo: 'courses',
      required: true,
      index: true,
      // Only an admin moves a session to another course.
      admin: { position: 'sidebar' },
    }),
    {
      name: 'cancelled',
      type: 'checkbox',
      admin: {
        position: 'sidebar',
        description:
          'The session will not take place: marked as cancelled on the page and left off the calendar.',
      },
    },
    {
      name: 'title',
      type: 'text',
      localized: true,
      admin: {
        description: 'Leave empty to show it as “Session 3”.',
      },
    },
    meetingsField(),
    {
      name: 'delivery',
      type: 'select',
      options: [...LOCATION_OPTIONS],
      admin: {
        description: 'How this session meets. Leave empty to follow the course location.',
      },
    },
    {
      // Markdown. The Arc editor replaces this textarea in a later step.
      name: 'description',
      type: 'textarea',
      localized: true,
      admin: {
        description: 'What the session covers. Markdown: **bold**, *italic*, lists, links.',
        rows: 6,
      },
    },
    bibliographyField(),
    activitiesField(),
    {
      // Orders the sessions that have no meeting; placed ones sort by time.
      name: 'position',
      type: 'number',
      admin: { hidden: true },
    },
  ],
  hooks: {
    afterChange: [refreshCourses],
    afterDelete: [refreshCourseAfterDelete],
  },
}
