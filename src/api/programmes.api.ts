import { type Locale } from '@/i18n/routing'
import { isPopulatedBridgeYear, sortBridgeYears } from '@/lib/bridge-years'
import { mediaImage, type MediaImage } from '@/lib/media-image'
import { previewWhere } from '@/lib/preview-access'
import { componentCoursesWhere } from '@/lib/programme'
import { relation as obj } from '@/lib/relation'
import type { Payload, Where } from 'payload'

import type { Course, Cycle, Media, Person, Programme, User } from '@/payload-types'

/** A course as the programme page lists it: a row with its cover and fellows. */
export type ProgrammeCourse = {
  id: number
  slug: string
  title: string
  type: Course['course_type']
  image: MediaImage | null
  /** ISO day of its first class, when it has one. */
  firstDay: string | null
  /** ISO day the course starts, for order (its cycle's start when it has no first day). */
  startDate: string
  fellows: string[]
}

/** A part of the year: its label and note, its cycle, and the courses it draws. */
export type ProgrammePart = {
  label: string
  description: string | null
  cycle: Cycle
  courses: ProgrammeCourse[]
}

export type BridgeYear = {
  programme: Programme
  cover: Media | null
  /** The parts in order, grouped by their cycle (a semester). */
  semesters: Array<{ cycle: Cycle; parts: ProgrammePart[] }>
}

/** The published courses a programme's components draw. */
const countCourses = async (payload: Payload, components: Programme['components']) => {
  const draws = (components ?? []).flatMap((c): Where[] => {
    const where = componentCoursesWhere(c)
    return where ? [where] : []
  })
  if (!draws.length) return 0
  const { totalDocs } = await payload.count({
    collection: 'courses',
    where: {
      and: [{ or: draws }, { tier: { equals: 'public' } }, { _status: { equals: 'published' } }],
    },
  })
  return totalDocs
}

/**
 * The published Bridge years with something to show, latest first: the first
 * is the current one. Order comes from the years in each slug, and a year
 * with no course, overview or open registration waits until it has one.
 */
export const listBridgeYears = async (payload: Payload, locale: Locale) => {
  const { docs } = await payload.find({
    collection: 'programmes',
    where: { and: [{ kind: { equals: 'bridge' } }, { _status: { equals: 'published' } }] },
    limit: 0,
    depth: 0,
    locale,
    fallbackLocale: 'en',
    select: { title: true, slug: true, overview: true, registration: true, components: true },
  })
  const years = sortBridgeYears(docs)
  const courses = await Promise.all(years.map((y) => countCourses(payload, y.components)))
  return years.flatMap((y, i) =>
    y.slug && isPopulatedBridgeYear({ ...y, courses: courses[i]! })
      ? [{ slug: y.slug, title: y.title }]
      : [],
  )
}

/**
 * A Bridge year: the current one (the first of `listBridgeYears`), or the
 * one `slug` names, with each of its components' courses worked out from its cycle
 * (ADR 0003 — a programme never stores its courses). `draft` reads the
 * latest draft, for the admin's live preview (draft mode only).
 */
export const getBridgeYear = async (
  payload: Payload,
  locale: Locale,
  { slug, draft = false, user = null }: { slug?: string; draft?: boolean; user?: User | null } = {},
): Promise<BridgeYear | null> => {
  // Draft mode outlives the preview that set it: a reader who may not edit
  // programmes reads the published year.
  const scope = draft ? await previewWhere(payload, 'programmes', user) : false
  const drafting = scope !== false
  const named = slug ?? (await listBridgeYears(payload, locale))[0]?.slug
  if (!named) return null
  const { docs } = await payload.find({
    collection: 'programmes',
    where: {
      and: [
        { kind: { equals: 'bridge' } },
        { slug: { equals: named } },
        ...(drafting ? [scope] : [{ _status: { equals: 'published' } }]),
      ],
    },
    draft: drafting,
    user,
    overrideAccess: false,
    limit: 1,
    depth: 1,
    locale,
    fallbackLocale: 'en',
  })
  const programme = docs[0]
  if (!programme) return null

  const parts = await Promise.all(
    (programme.components ?? []).map(async (component): Promise<ProgrammePart | null> => {
      const cycle = obj<Cycle>(component.cycle)
      if (!cycle) return null
      const { docs: courses } = await payload.find({
        collection: 'courses',
        where: {
          and: [
            componentCoursesWhere(component)!,
            { tier: { equals: 'public' } },
            { _status: { equals: 'published' } },
          ],
        },
        sort: 'title',
        limit: 0,
        depth: 2,
        locale,
        fallbackLocale: 'en',
        select: {
          slug: true,
          title: true,
          course_type: true,
          fellows: true,
          cover_image: true,
          first_day: true,
        },
        populate: { people: { name: true } },
      })
      return {
        label: component.label,
        description: component.description ?? null,
        cycle,
        courses: courses
          .map((c): ProgrammeCourse => {
            const cover = obj<Media>(c.cover_image)
            return {
              id: c.id,
              slug: c.slug ?? String(c.id),
              title: c.title,
              type: c.course_type,
              image: mediaImage(cover) ?? null,
              firstDay: c.first_day?.slice(0, 10) ?? null,
              startDate:
                c.first_day ?? (cycle.start_date ?? `${cycle.start_year}-01-01`).slice(0, 10),
              fellows: (c.fellows ?? []).flatMap((f) => obj<Person>(f)?.name ?? []),
            }
          })
          // The part's courses in the order they start.
          .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.title.localeCompare(b.title)),
      }
    }),
  )

  const semesters: BridgeYear['semesters'] = []
  for (const part of parts) {
    if (!part) continue
    const last = semesters.at(-1)
    if (last && last.cycle.id === part.cycle.id) last.parts.push(part)
    else semesters.push({ cycle: part.cycle, parts: [part] })
  }

  return { programme, cover: obj<Media>(programme.cover), semesters }
}
