import type {
  CollectionBeforeValidateHook,
  PayloadRequest,
  TextFieldSingleValidation,
} from 'payload'

import { isAdminUser } from '@/access'
import { routing, type Locale } from '@/i18n/routing'
import { courseSubmitGaps, type CourseAllLocales, type SubmitGap } from '@/lib/course-submit-gate'
import { LATEST_VERSION_SORT } from '@/lib/latest-version'

const isLocale = (code: unknown): code is Locale =>
  routing.locales.some((locale) => locale === code)

/**
 * What a write sends for a localized field, by language: the write's own
 * language, or each language at once with `locale: 'all'`.
 */
export const sentByLocale = <V>(locale: string | undefined, sent: unknown) => {
  const byLocale: Partial<Record<Locale, V>> = {}
  if (sent === undefined) return byLocale
  if (isLocale(locale)) byLocale[locale] = sent as V
  else if (locale === 'all' && sent !== null && typeof sent === 'object')
    for (const [code, value] of Object.entries(sent))
      if (isLocale(code)) byLocale[code] = value as V
  return byLocale
}

const SENT_TITLES = 'courseSentTitles'

/**
 * Payload checks a localized field one language at a time, so the title check
 * cannot see what a `locale: 'all'` write sends for the other language. This
 * hook records the sent titles for `titledInOneLanguage`.
 */
export const recordSentTitles: CollectionBeforeValidateHook = ({ data, req }) => {
  req.context[SENT_TITLES] = sentByLocale<string>(req.locale, data?.title)
  return data
}

/**
 * A course needs a title in one language (D4), so a full save in the other one, such as a
 * submit or a withdraw, keeps an Arabic-only course valid. Drafts skip validation.
 */
export const titledInOneLanguage: TextFieldSingleValidation = async (value, { id, req }) => {
  if (value?.trim()) return true
  const titles: Partial<Record<Locale, string | null>> = {
    ...(await storedCourse(req, id)).title,
    ...(req.context[SENT_TITLES] as Partial<Record<Locale, string>> | undefined),
    ...sentByLocale<string | null>(req.locale, value ?? null),
  }
  return (
    routing.locales.some((locale) => Boolean(titles[locale]?.trim())) ||
    'Add a title in English or Arabic.'
  )
}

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
  const overlay = <V>(all: Partial<Record<Locale, V>> | null | undefined, sent: unknown) => ({
    ...all,
    ...sentByLocale<V>(req.locale, sent),
  })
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
