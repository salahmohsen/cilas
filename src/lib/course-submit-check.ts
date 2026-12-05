import type { PayloadRequest } from 'payload'

import { isAdminUser } from '@/access'
import { routing, type Locale } from '@/i18n/routing'
import { courseSubmitGaps, type CourseAllLocales, type SubmitGap } from '@/lib/course-submit-gate'
import { LATEST_VERSION_SORT } from '@/lib/latest-version'

/** The latest stored version of a course, in every language. */
export const storedCourse = async (
  req: PayloadRequest,
  id: number | string | null | undefined,
): Promise<CourseAllLocales> => {
  if (id == null) return {}
  // The adapter reads, not `payload.findVersions`: a local read with `locale: 'all'`
  // would set `req.locale` for the rest of this save.
  const { docs } = await req.payload.db.findVersions({
    collection: 'courses',
    where: { parent: { equals: id }, latest: { equals: true } },
    sort: LATEST_VERSION_SORT,
    limit: 1,
    locale: 'all',
    req,
  })
  return (docs[0]?.version as CourseAllLocales | undefined) ?? {}
}

/**
 * What a fellow's submit of a course that is not live still needs (D4): a title
 * and a description in one language, a course type and a session. The stored
 * draft gives every language; the write or the form overlays the language it sends.
 */
export const courseSubmitGapsOf = async (
  id: number | null,
  data: { title?: unknown; description?: unknown; course_type?: unknown },
  req: PayloadRequest,
) => {
  const stored = await storedCourse(req, id)
  const sessions =
    id === null
      ? 0
      : (
          await req.payload.db.count({
            collection: 'sessions',
            where: { course: { equals: id } },
            req,
          })
        ).totalDocs
  const locale = routing.locales.find((code) => code === req.locale)
  const overlay = <V>(all: Partial<Record<Locale, V>> | null | undefined, sent: unknown) =>
    locale && sent !== undefined ? { ...all, [locale]: sent as V } : all
  return courseSubmitGaps(
    {
      title: overlay(stored.title, data.title),
      description: overlay(stored.description, data.description),
      course_type:
        data.course_type === undefined ? stored.course_type : (data.course_type as string | null),
    },
    sessions,
  )
}

/**
 * The submit gate's message for one field of a fellow's course that is not
 * live, or null when the gate would not refuse it there. The dashboard shows it
 * after a refused submit, where the gate's own error does not stay.
 */
export const submitGapOf = async (
  field: SubmitGap['field'],
  id: number,
  data: Parameters<typeof courseSubmitGapsOf>[1],
  req: PayloadRequest,
) => {
  if (!req.user || isAdminUser(req.user)) return null
  const row = await req.payload.db.findOne<{ id: number; _status?: string }>({
    collection: 'courses',
    where: { id: { equals: id } },
    req,
  })
  if (row?._status === 'published') return null
  const gaps = await courseSubmitGapsOf(id, data, req)
  return gaps.find((gap) => gap.field === field)?.message ?? null
}
