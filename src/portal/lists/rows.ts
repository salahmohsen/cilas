import 'server-only'

import type { Payload, Where } from 'payload'

import { adminViewOf, ownsViaAuthors, ownsViaFellows } from '@/access'
import type { CourseType } from '@/fields/course-type'
import { waitingApplicantChoices } from '@/forms/applicants'
import type { Locale } from '@/i18n/routing'
import type { Season } from '@/lib/cycle'
import { mediaPopulate, mediaThumbnail } from '@/lib/media-image'
import { relId } from '@/lib/relation'
import {
  candidateIds,
  findCopies,
  PARENT_SELECT,
  findMain,
  gate,
  keyedRows,
  type Entry,
} from '@/lib/review-candidates'
import { ADMIN_VISIBLE, KEY_WHERE, LIVE_MAIN, waitsOn, type StatusKey } from '@/lib/review-status'
import { titleOf } from '@/lib/title-of'
import type { Media, User } from '@/payload-types'

import { heldCount } from './course-meta'
import { filtered, type ListFilters, type ListSort } from './list-params'
import {
  clampPage,
  GROUPS,
  groupOf,
  MAX_SEARCH_PARENTS,
  PAGE_SIZE,
  PAGED,
  pagedOf,
  searchTermOf,
  workKeys,
  type GroupId,
  type ListCollection,
  type ListKind,
  type PagedGroup,
} from './groups'

export type ListRow = {
  id: number
  collection: ListCollection
  key: StatusKey
  group: GroupId
  title: string | null
  cover: string | null
  updatedAt: string
  waitingSince: string | null
  owners: string[]
  tier: 'public' | 'community' | null
  course: {
    type: CourseType | null
    season: Season | null
    year: number | null
    held: number
    total: number
    waitingApplicants: number
  } | null
}

/** The number of rows a tab holds: the reader's rows in that group, with no search, filter or tab. */
export type GroupCount = { id: GroupId; count: number }

/**
 * One list, in one order. `rows` holds the first pages of the rows under the
 * search, the filters and the tab; `matched` counts them all, and `hasMore`
 * says Show more has rows to add. `total` counts every row the reader may
 * read (the empty state reads it), and `counts` every group of the list, in
 * order, zero included: the tab labels.
 */
export type ListResult = {
  rows: ListRow[]
  matched: number
  hasMore: boolean
  total: number
  counts: GroupCount[]
}

export type ListQuery = {
  collection: ListCollection
  search: string | null
  only: GroupId | null
  filters: ListFilters
  sort: ListSort
  /** How many pages of `PAGE_SIZE` rows the list shows. */
  page: number
}

/** What the order of a list reads from a row: its group, the title it shows, its date, and its id for ties. */
type Ordered = { id: number; group: GroupId; title: string | null; updatedAt: string }

/** The groups Suggested puts first: what waits on the reader, then what waits on the author. */
const FIRST: readonly GroupId[] = ['needsYou', 'waitingOnAuthor']
const rankOf = (group: GroupId) => {
  const at = FIRST.indexOf(group)
  return at === -1 ? FIRST.length : at
}

/**
 * The one order of a list, by what each row shows: Suggested (what waits on
 * someone first, then newest first), its date, or its title in the reader's
 * language (the other language when it has none). A row with no title goes
 * last either way; the id breaks ties.
 */
const rowOrder = ({ key, direction }: ListSort, locale: Locale) => {
  const collator = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' })
  const sign = direction === 'asc' ? 1 : -1
  return (a: Ordered, b: Ordered) => {
    if (key === 'suggested')
      return (
        rankOf(a.group) - rankOf(b.group) || b.updatedAt.localeCompare(a.updatedAt) || b.id - a.id
      )
    if (key === 'title' && (a.title === null) !== (b.title === null))
      return a.title === null ? 1 : -1
    const by =
      key === 'title'
        ? collator.compare(a.title ?? '', b.title ?? '')
        : a.updatedAt.localeCompare(b.updatedAt)
    return sign * (by || a.id - b.id)
  }
}

/** The kind of list an account gets, or null when it may open none. */
export const listKindOf = (user: User, collection: ListCollection): ListKind | null => {
  const view = adminViewOf(user)
  if (view === 'admin') return 'admin'
  if (view === 'fellow') return collection === 'articles' ? 'ownerArticles' : 'fellowCourses'
  if (view === 'student') return collection === 'articles' ? 'ownerArticles' : null
  return null
}

type Ctx = {
  payload: Payload
  user: User
  collection: ListCollection
  kind: ListKind
  base: Where
  locale: Locale
  spaces: ReadonlySet<number>
}

const ownershipOf = (collection: ListCollection) =>
  collection === 'articles' ? ownsViaAuthors : ownsViaFellows

/**
 * The rows the reader's list may hold. An owner list holds the reader's own
 * documents, never the public archive. An admin list holds what
 * `ADMIN_VISIBLE` names, and the admin's own rows.
 */
export const baseWhere = (
  user: User,
  collection: ListCollection,
  kind: ListKind,
): Where | false => {
  const owned = ownershipOf(collection)(user)
  if (kind !== 'admin') return owned
  return { or: [ADMIN_VISIBLE, ...(owned === false ? [] : [owned])] }
}

/** The fields a list row needs beyond its keys, and the full read: a list shows every key. */
const LIST_ROWS = {
  select: { main: { tier: true, cover_image: true }, version: { cover_image: true } },
  read: 'full',
} as const

/**
 * The copy of a document a list shows, on its card and in its side panel
 * alike: the owner's newest writing. An admin sees the latest version only
 * where it waits on the admin; otherwise what was approved or sent back.
 */
export const shownCopy = <M, L>(
  viewer: 'owner' | 'admin',
  key: StatusKey,
  main: M,
  latest: L | null,
): M | L => (viewer === 'owner' || waitsOn(key) === 'admin' ? (latest ?? main) : main)

/** The row a list shows (`shownCopy`). The cover comes from the same row as the title. */
const sourceOf = ({ kind }: Ctx, { main, latest, key }: Entry) =>
  shownCopy(kind === 'admin' ? 'admin' : 'owner', key, main, latest)

const coverUrls = async (ctx: Ctx, ids: number[]) => {
  if (ids.length === 0) return new Map<number, string | null>()
  const { docs } = await ctx.payload.find({
    collection: 'media',
    where: { id: { in: ids } },
    select: { ...mediaPopulate, sizes: true },
    depth: 0,
    pagination: false,
    ...gate(ctx),
  })
  return new Map(docs.map((media) => [media.id, mediaThumbnail(media as Media) ?? null]))
}

type CourseMeta = NonNullable<ListRow['course']>
type Details = { owners: string[]; course: CourseMeta | null }

const namesOf = (people: unknown) =>
  ((people ?? []) as Array<{ name?: string | null } | number>).flatMap((person) =>
    typeof person === 'object' && person.name ? [person.name] : [],
  )

/**
 * What a row shows beyond its keys, in one gated read of the shown rows at
 * depth 1: an admin sees the owners' names, a course has its type and cycle,
 * and a course has its session counts from one more read, grouped by course,
 * and the number of its applicants that wait, in the courses the reader reviews.
 */
const detailsOf = async (ctx: Ctx, ids: number[]) => {
  const details = new Map<number, Details>()
  const isCourses = ctx.collection === 'courses'
  if (ids.length === 0 || (!isCourses && ctx.kind !== 'admin')) return details
  const [rows, sessions, waiting] = await Promise.all([
    findMain(ctx, {
      where: { and: [ctx.base, { id: { in: ids } }] },
      select: isCourses ? { course_type: true, cycle: true, fellows: true } : { authors: true },
      populate: { people: { name: true }, cycles: { season: true, start_year: true } },
      depth: 1,
    }),
    isCourses
      ? ctx.payload.find({
          collection: 'sessions',
          where: { course: { in: ids } },
          select: { course: true, meetings: true, cancelled: true },
          depth: 0,
          pagination: false,
          ...gate(ctx),
        })
      : null,
    isCourses ? waitingApplicantChoices(ctx.payload, ctx.user, ids) : [],
  ])
  const waitingOf = new Map<number, number>()
  for (const { course } of waiting) waitingOf.set(course, (waitingOf.get(course) ?? 0) + 1)
  const sessionsOf = new Map<number, NonNullable<typeof sessions>['docs']>()
  for (const session of sessions?.docs ?? []) {
    const course = relId(session.course) as number
    sessionsOf.set(course, [...(sessionsOf.get(course) ?? []), session])
  }
  const now = new Date()
  for (const doc of rows.docs) {
    const cycle = typeof doc.cycle === 'object' ? (doc.cycle as Record<string, never>) : null
    details.set(doc.id, {
      owners: ctx.kind === 'admin' ? namesOf(isCourses ? doc.fellows : doc.authors) : [],
      course: isCourses
        ? {
            type: (doc.course_type as CourseType | null | undefined) ?? null,
            season: (cycle?.season as Season | undefined) ?? null,
            year: (cycle?.start_year as number | undefined) ?? null,
            ...heldCount(sessionsOf.get(doc.id) ?? [], now),
            waitingApplicants: waitingOf.get(doc.id) ?? 0,
          }
        : null,
    })
  }
  return details
}

type Shown = { entry: Entry; group: GroupId }

const buildRows = async (ctx: Ctx, shown: Shown[]): Promise<ListRow[]> => {
  const coverIds = shown.flatMap(({ entry }) => {
    const id = relId(sourceOf(ctx, entry).cover_image)
    return typeof id === 'number' ? [id] : []
  })
  const [covers, details] = await Promise.all([
    coverUrls(ctx, [...new Set(coverIds)]),
    detailsOf(
      ctx,
      shown.map(({ entry }) => entry.id),
    ),
  ])
  return shown.map(({ entry, group }) => {
    const { main, latest, key } = entry
    const source = sourceOf(ctx, entry)
    const cover = relId(source.cover_image)
    return {
      id: entry.id,
      collection: ctx.collection,
      key,
      group,
      title: titleOf(source.title, ctx.locale),
      cover: typeof cover === 'number' ? (covers.get(cover) ?? null) : null,
      updatedAt: PAGED.has(group) ? main.updatedAt : (latest ?? main).updatedAt,
      waitingSince: waitsOn(key) === 'admin' && latest ? latest.updatedAt : null,
      owners: details.get(entry.id)?.owners ?? [],
      tier: main.tier === 'public' || main.tier === 'community' ? main.tier : null,
      course: details.get(entry.id)?.course ?? null,
    }
  })
}

const titleLike = (term: string): Where[] => [
  { 'title.en': { like: term } },
  { 'title.ar': { like: term } },
]

type Search = { term: string; parents: number[] }

/**
 * A row matches when the title of its main row or of its latest version
 * matches, in either language: a row can show either title, and a draft that
 * was never published has its newest title in its versions only. The version
 * read is gated, so a reader finds only the versions they may read, and a
 * parent it names still has to pass the base `where` on its main row. `like`
 * keeps `%` and `_` as wildcards. They only widen a match over rows the
 * reader may read. `searchTermOf` caps the term, and the parents are the
 * newest `MAX_SEARCH_PARENTS`.
 */
const searchOf = async (ctx: Ctx, raw: string | null): Promise<Search | null> => {
  const term = searchTermOf(raw)
  if (!term) return null
  const { docs } = await findCopies(ctx, {
    where: {
      and: [
        { latest: { equals: true } },
        { or: [{ 'version.title.en': { like: term } }, { 'version.title.ar': { like: term } }] },
      ],
    },
    select: PARENT_SELECT,
    sort: '-updatedAt',
    limit: MAX_SEARCH_PARENTS,
  })
  return { term, parents: docs.map((version) => relId(version.parent) as number) }
}

const matchingWork = async (ctx: Ctx, search: Search, workIds: number[]) => {
  const { docs } = workIds.length
    ? await findMain(ctx, {
        where: { and: [ctx.base, { id: { in: workIds } }, { or: titleLike(search.term) }] },
        select: { id: true },
      })
    : { docs: [] }
  return new Set([...search.parents, ...docs.map((doc) => doc.id)])
}

const pagedTerm = (ctx: Ctx, group: PagedGroup): Where => {
  const spaces = [...ctx.spaces]
  if (group === 'published') return LIVE_MAIN
  if (group === 'teachingNow')
    return spaces.length ? { or: [LIVE_MAIN, { id: { in: spaces } }] } : LIVE_MAIN
  return spaces.length
    ? { and: [KEY_WHERE.rejected.where, { id: { not_in: spaces } }] }
    : KEY_WHERE.rejected.where
}

/** The terms of the filters a list holds: an article's tier, a course's type and cycle. */
const filterTerms = (filters: ListFilters): Where[] => [
  ...(filters.tier.length ? [{ tier: { in: filters.tier } }] : []),
  ...(filters.type.length ? [{ course_type: { in: filters.type } }] : []),
  ...(filters.cycle.length ? [{ cycle: { in: filters.cycle } }] : []),
]

/** The rows of one paged group: the reader's, in that group, without the work rows, under the search and the filters. */
const pagedWhere = (
  ctx: Ctx,
  group: PagedGroup,
  workIds: number[],
  search: Search | null,
  filters: ListFilters | null,
): Where => ({
  and: [
    ctx.base,
    pagedTerm(ctx, group),
    ...(filters ? filterTerms(filters) : []),
    ...(workIds.length ? [{ id: { not_in: workIds } }] : []),
    ...(search
      ? [
          {
            or: [
              ...titleLike(search.term),
              ...(search.parents.length ? [{ id: { in: search.parents } }] : []),
            ],
          },
        ]
      : []),
  ],
})

/**
 * The size of each paged group, with no search and no tab: one gated count
 * each, but for the groups in `known`, whose size the list's own read gives.
 */
const pagedCounts = async (ctx: Ctx, workIds: number[], known: ReadonlySet<PagedGroup>) =>
  (
    await Promise.all(
      GROUPS[ctx.kind]
        .filter(pagedOf)
        .filter((id) => !known.has(id))
        .map(async (id): Promise<GroupCount> => {
          const { totalDocs } = await ctx.payload.count({
            collection: ctx.collection,
            where: pagedWhere(ctx, id, workIds, null, null),
            ...gate(ctx),
          })
          return { id, count: totalDocs }
        }),
    )
  ).flat()

type PagedRead = { group: PagedGroup; items: Ordered[]; total: number }

/**
 * The titles a row of an owner list shows: its latest copy's (`sourceOf`), in
 * both languages, read in one gated version read. An admin list shows the
 * main row's title for a paged row, so it reads none.
 */
const latestTitles = async (ctx: Ctx, ids: number[]) => {
  if (ctx.kind === 'admin' || ids.length === 0) return new Map<number, unknown>()
  const { docs } = await findCopies(ctx, {
    where: { and: [{ latest: { equals: true } }, { parent: { in: ids } }] },
    select: { parent: true, version: { title: true } },
    locale: 'all',
  })
  return new Map(
    docs.map((copy) => [
      relId(copy.parent) as number,
      (copy.version as { title?: unknown } | undefined)?.title,
    ]),
  )
}

/**
 * The rows of the paged groups the list shows, under the search and the
 * filters, read light. Each leaves out every work row, so a document sits in
 * one group. By date (Suggested, Newest, Oldest) the database pages each
 * group: the first `limit` rows of each are all the merged list can need. By
 * title every row is read, with the title its card shows, so the whole list
 * takes one order before it is cut into pages.
 */
const pagedItems = async (
  ctx: Ctx,
  query: ListQuery,
  workIds: number[],
  search: Search | null,
  limit: number,
): Promise<PagedRead[]> =>
  Promise.all(
    GROUPS[ctx.kind]
      .filter(pagedOf)
      .filter((id) => !query.only || query.only === id)
      .map(async (group): Promise<PagedRead> => {
        const where = pagedWhere(ctx, group, workIds, search, query.filters)
        if (query.sort.key !== 'title') {
          const found = await findMain(ctx, {
            where,
            select: { updatedAt: true },
            pagination: true,
            limit,
            page: 1,
            sort:
              query.sort.key === 'updated' && query.sort.direction === 'asc'
                ? ['updatedAt', 'id']
                : ['-updatedAt', '-id'],
          })
          return {
            group,
            items: found.docs.map((doc) => ({
              id: doc.id,
              group,
              title: null,
              updatedAt: doc.updatedAt,
            })),
            total: found.totalDocs,
          }
        }
        const { docs } = await findMain(ctx, {
          where,
          select: { title: true, updatedAt: true },
          locale: 'all',
        })
        const latest = await latestTitles(
          ctx,
          docs.map((doc) => doc.id),
        )
        return {
          group,
          items: docs.map((doc) => ({
            id: doc.id,
            group,
            title: titleOf(latest.get(doc.id) ?? doc.title, ctx.locale),
            updatedAt: doc.updatedAt,
          })),
          total: docs.length,
        }
      }),
  )

/** The work rows that the filters keep, in one gated read; all of them under no filter. */
const filteredWork = async (ctx: Ctx, filters: ListFilters, workIds: number[]) => {
  const terms = filterTerms(filters)
  if (terms.length === 0 || workIds.length === 0) return null
  const { docs } = await findMain(ctx, {
    where: { and: [ctx.base, { id: { in: workIds } }, ...terms] },
    select: { id: true },
  })
  return new Set(docs.map((doc) => doc.id))
}

/**
 * The ids of every course that has a space the fellow may read. A fellow listed
 * on a course reads its space also when the course is not live. The list holds
 * only the fellow's own courses, so only the ids of those match a row. A fellow
 * who cannot read spaces (spaces mode off) gets none: `disableErrors` turns the
 * refusal into an empty answer, so the list still loads.
 */
const coursesWithSpace = async (ctx: Omit<Ctx, 'spaces'>) => {
  if (ctx.kind !== 'fellowCourses') return new Set<number>()
  const { docs } = await ctx.payload.find({
    collection: 'spaces',
    where: { course: { exists: true } },
    select: { course: true },
    depth: 0,
    pagination: false,
    disableErrors: true,
    ...gate(ctx),
  })
  return new Set(
    docs.flatMap((space) =>
      typeof relId(space.course) === 'number' ? [relId(space.course) as number] : [],
    ),
  )
}

const NOTHING: ListResult = { rows: [], matched: 0, hasMore: false, total: 0, counts: [] }

/**
 * The list of one reader, or nothing when the account may open no list of
 * this collection (`listKindOf`). Every read is gated, but for the waiting
 * applicants, which `waitingApplicantChoices` scopes to the reader. The ownership `where`
 * is in the base `where` of an owner list; a version read adds none, because
 * version access keeps an owner to the versions that name them. The work set
 * is rebuilt on every call: it is bounded by the rows the reader may read.
 */
export const loadList = async (
  payload: Payload,
  user: User,
  query: ListQuery,
  locale: Locale,
): Promise<ListResult> => {
  const kind = listKindOf(user, query.collection)
  if (!kind) return NOTHING
  const base = baseWhere(user, query.collection, kind)
  if (base === false) return NOTHING
  const bare = { payload, user, collection: query.collection, kind, base, locale }
  const ctx: Ctx = { ...bare, spaces: await coursesWithSpace(bare) }
  const [{ totalDocs: total }, candidates] = await Promise.all([
    payload.count({ collection: ctx.collection, where: base, ...gate(ctx) }),
    candidateIds(ctx, workKeys(ctx.kind)),
  ])
  const entries = await keyedRows(ctx, candidates, LIST_ROWS)
  const work = [...entries.values()]
    .map((entry): Shown => ({
      entry,
      group: groupOf(entry.key, ctx.kind, { hasSpace: ctx.spaces.has(entry.id) }),
    }))
    .filter(({ group }) => !PAGED.has(group))
  const workIds = work.map(({ entry }) => entry.id)
  const search = await searchOf(ctx, query.search)
  const limit = PAGE_SIZE * clampPage(query.page)
  const [matches, kept, reads] = await Promise.all([
    search ? matchingWork(ctx, search, workIds) : null,
    filteredWork(ctx, query.filters, workIds),
    pagedItems(ctx, query, workIds, search, limit),
  ])
  const shownWork = work.filter(
    ({ entry, group }) =>
      (!matches || matches.has(entry.id)) &&
      (!kept || kept.has(entry.id)) &&
      (!query.only || query.only === group),
  )
  const items = [
    ...shownWork.map(({ entry, group }): Ordered => ({
      id: entry.id,
      group,
      title: titleOf(sourceOf(ctx, entry).title, locale),
      updatedAt: (entry.latest ?? entry.main).updatedAt,
    })),
    ...reads.flatMap((read) => read.items),
  ].sort(rowOrder(query.sort, locale))
  const matched = shownWork.length + reads.reduce((sum, read) => sum + read.total, 0)
  const page = items.slice(0, limit)
  const pagedEntries = await keyedRows(
    ctx,
    page.filter((item) => pagedOf(item.group)).map((item) => item.id),
    LIST_ROWS,
  )
  const workOf = new Map(shownWork.map((shown) => [shown.entry.id, shown]))
  const rows = await buildRows(
    ctx,
    page.flatMap((item): Shown[] => {
      const entry = workOf.get(item.id)?.entry ?? pagedEntries.get(item.id)
      return entry ? [{ entry, group: item.group }] : []
    }),
  )
  // With no search, filter or tab, each paged group's read gives its size.
  const unnarrowed = !search && !filtered(query.filters) && !query.only
  const known = new Set(unnarrowed ? reads.map((read) => read.group) : [])
  const counted = await pagedCounts(ctx, workIds, known)
  const counts = GROUPS[ctx.kind].map(
    (id): GroupCount =>
      counted.find((count) => count.id === id) ??
      (pagedOf(id)
        ? { id, count: reads.find((read) => read.group === id)?.total ?? 0 }
        : { id, count: work.filter((row) => row.group === id).length }),
  )
  return { rows, matched, hasMore: matched > page.length, total, counts }
}
