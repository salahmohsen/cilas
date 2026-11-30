import type { Payload, PayloadRequest } from 'payload'

import { isAdminUser } from '@/access'
import type { CourseType } from '@/fields/course-type'
import { routing, type Locale } from '@/i18n/routing'
import { inSnapshot } from '@/lib/read-snapshot'
import { relId, relIds } from '@/lib/relation'
import type { ReviewRequest, Tier } from '@/lib/review'
import {
  diffBaseId,
  labelKey,
  RELATED,
  reviewDiff,
  type LabelTarget,
  type ReviewDiff,
} from '@/lib/review-diff'
import { waitsOn, type ReviewedDoc } from '@/lib/review-status'
import { OWNER_FIELD, REVIEW_EVENT_FIELD } from '@/lib/reviewed-collections'
import type { ReviewedCollection } from '@/lib/reviewed-fields'
import { titleOf } from '@/lib/title-of'
import type { Article, Course, Publication, User } from '@/payload-types'

import { readDocumentIn, type ReviewedRead } from './read-document'

/** The facts row under the byline, by collection. Labels are the page's job. */
export type PaneFacts =
  | {
      kind: 'article'
      requestedTier: 'community' | 'public' | null
      /** The language it is translated from, when the article is a translation. */
      translatedFrom: string | null
      tagCount: number
      locales: Locale[]
    }
  | {
      kind: 'course'
      /** Pass it to `courseTypeKey` for its label. */
      courseType: CourseType
      mode: NonNullable<Course['location']>
      languages: NonNullable<Course['teaching_languages']>
      startDate: string | null
      sessionCount: number
      locales: Locale[]
      fellows: string[]
    }
  | { kind: 'publication'; publicationKind: string | null; locales: Locale[] }

export type ReviewPane = {
  collection: ReviewedCollection
  id: number
  /** The document as the reader sees it: rows, key, history, sessions. */
  read: ReviewedRead
  /** The latest copy's title in the reader's language, else the other, else null. */
  title: string | null
  /** Who owns it: the authors, fellows or editors of the latest copy. */
  byline: string[]
  facts: PaneFacts
  /** `none` when the key has nothing to compare (a first submission, or no change waits). */
  diff: ReviewDiff
  /** A course's cycles for the Cycle select, newest first; empty for the other collections. */
  cycles: { id: number; title: string }[]
  /** The cycle and tier a live course has now; null for any other document. */
  live: { cycle: number | null; tier: Tier } | null
  /** Names of the people who become fellows when this course is approved. */
  newFellows: string[]
  /** The decision buttons show only while the document waits on an admin. */
  waitsOnAdmin: boolean
  /** What the owner asks while it waits: a change, or to remove it. */
  asked: ReviewRequest | null
}

const namesOf = (value: unknown): string[] =>
  (Array.isArray(value) ? value : []).flatMap((person) =>
    typeof person === 'object' &&
    person !== null &&
    typeof (person as { name?: unknown }).name === 'string'
      ? [(person as { name: string }).name]
      : [],
  )

/** Locales in which the title has text. */
const localesOf = (title: unknown): Locale[] => {
  const byLocale = (typeof title === 'object' && title !== null ? title : {}) as Record<
    string,
    unknown
  >
  return routing.locales.filter(
    (locale) => typeof byLocale[locale] === 'string' && byLocale[locale] !== '',
  )
}

/** The name or title of each related document a diff may show, by `labelKey`. */
const relatedLabels = async (
  payload: Payload,
  req: PayloadRequest,
  ids: Record<LabelTarget, number[]>,
  locale: Locale,
) => {
  const labels = new Map<string, string>()
  const load = async (target: LabelTarget, label: 'name' | 'title' | 'alt') => {
    if (ids[target].length === 0) return
    const { docs } = await payload.find({
      collection: target,
      where: { id: { in: ids[target] } },
      select: { [label]: true },
      depth: 0,
      pagination: false,
      locale,
      overrideAccess: true,
      req,
    })
    for (const doc of docs) {
      const text = (doc as unknown as Record<string, unknown>)[label]
      if (typeof text === 'string' && text) labels.set(labelKey(target, doc.id), text)
    }
  }
  await load('people', 'name')
  await load('articles', 'title')
  await load('media', 'alt')
  return labels
}

/** The copy a decision is read against, or `pruned` when the version is gone. */
const diffOf = async (
  payload: Payload,
  req: PayloadRequest,
  read: ReviewedRead,
  collection: ReviewedCollection,
  id: number,
  locale: Locale,
): Promise<ReviewDiff> => {
  // A resubmission or a published edit; every other key has nothing waiting to compare.
  if (read.key !== 'submitted' && read.key !== 'published_edits') return { kind: 'none' }
  const { docs: events } = await payload.find({
    collection: 'review-events',
    where: { [REVIEW_EVENT_FIELD[collection]]: { equals: id } },
    sort: ['at', 'id'],
    select: { to: true, version: true },
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  const baseId = diffBaseId(
    events.map(({ to, version }) => ({ to, version: version ?? null })),
    read.main._status === 'published',
  )
  if (baseId === null) return { kind: 'none' }
  let base: ReviewedDoc | null
  if (baseId === 'live') base = read.everyLocale.main
  else {
    const version = await payload.findVersionByID({
      collection,
      id: String(baseId),
      depth: 0,
      locale: 'all',
      disableErrors: true,
      overrideAccess: true,
      req,
    })
    base = version ? ({ ...(version.version as object), id } as ReviewedDoc) : null
  }
  const wanted: Record<LabelTarget, Set<number>> = {
    people: new Set(),
    articles: new Set(),
    media: new Set(),
  }
  for (const [field, target] of Object.entries(RELATED[collection]))
    for (const doc of [base, read.everyLocale.latest])
      for (const id of relIds(doc?.[field])) wanted[target].add(id)
  const labels = await relatedLabels(
    payload,
    req,
    {
      people: [...wanted.people],
      articles: [...wanted.articles],
      media: [...wanted.media],
    },
    locale,
  )
  return reviewDiff(collection, base, read.everyLocale.latest, labels)
}

const factsOf = (
  read: ReviewedRead,
  collection: ReviewedCollection,
  fellows: string[],
): PaneFacts => {
  const locales = localesOf(read.everyLocale.latest.title)
  if (collection === 'articles') {
    const article = read.latest as Article
    return {
      kind: 'article',
      requestedTier: article.requested_tier ?? null,
      translatedFrom: article.translation?.original_language ?? null,
      tagCount: article.tags?.length ?? 0,
      locales,
    }
  }
  if (collection === 'courses') {
    const course = read.latest as Course
    return {
      kind: 'course',
      courseType: course.course_type,
      mode: course.location ?? [],
      languages: course.teaching_languages ?? [],
      startDate: course.first_day ?? null,
      sessionCount: read.sessions.length,
      locales,
      fellows,
    }
  }
  return {
    kind: 'publication',
    publicationKind: (read.latest as Publication).kind ?? null,
    locales,
  }
}

/**
 * Everything the To review pane shows for one document, read in one snapshot
 * so the access check, the rows, the history and the diff describe one state.
 * Admin only: it throws for anyone else, and a route returns not found first.
 * Null when the document does not exist.
 */
export const reviewPane = async (
  payload: Payload,
  user: User,
  target: { collection: ReviewedCollection; id: number },
  locale: Locale,
): Promise<ReviewPane | null> => {
  if (!isAdminUser(user)) throw new Error('To review is for admins')
  const { collection, id } = target
  return inSnapshot(payload, async (req) => {
    const read = await readDocumentIn(payload, req, user, target, locale)
    if (!read) return null
    const byline = namesOf((read.latest as unknown as ReviewedDoc)[OWNER_FIELD[collection]])
    const isCourse = collection === 'courses'
    const diff = await diffOf(payload, req, read, collection, id, locale)

    const cycles = isCourse
      ? (
          await payload.find({
            collection: 'cycles',
            select: { title: true },
            sort: '-start_date',
            depth: 0,
            pagination: false,
            overrideAccess: true,
            req,
          })
        ).docs.flatMap(({ id: cycle, title }) => (title ? [{ id: cycle, title }] : []))
      : []

    const main = read.main as Course
    const live =
      isCourse && read.main._status === 'published'
        ? { cycle: relId(main.cycle) ?? null, tier: main.tier }
        : null

    let newFellows: string[] = []
    if (isCourse) {
      const fellowPeople = (read.latest as Course).fellows ?? []
      const nameById = new Map(
        fellowPeople.flatMap((person) =>
          typeof person === 'object' ? [[person.id, person.name] as const] : [],
        ),
      )
      const personIds = relIds(fellowPeople)
      if (personIds.length > 0) {
        const { docs: accounts } = await payload.find({
          collection: 'users',
          where: { person: { in: personIds } },
          select: { roles: true, person: true },
          depth: 0,
          pagination: false,
          overrideAccess: true,
          req,
        })
        newFellows = accounts
          .filter(({ roles }) => !(roles ?? []).includes('fellow'))
          .flatMap(({ person }) => nameById.get(relId(person) as number) ?? [])
      }
    }

    const waitsOnAdmin = waitsOn(read.key) === 'admin'
    return {
      collection,
      id,
      read,
      title: titleOf((read.latest as unknown as ReviewedDoc).title, locale),
      byline,
      facts: factsOf(read, collection, isCourse ? byline : []),
      diff,
      cycles,
      live,
      newFellows,
      waitsOnAdmin,
      asked: !waitsOnAdmin
        ? null
        : read.key === 'published_removal'
          ? 'removal'
          : read.key === 'published_edits'
            ? 'changes'
            : null,
    } satisfies ReviewPane
  })
}
