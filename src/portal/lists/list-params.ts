import { COURSE_TYPE_OPTIONS, type CourseType } from '@/fields/course-type'
import type { Locale } from '@/i18n/routing'
import { recordIdOf } from '@/lib/record-id'

import {
  clampPage,
  groupOfKind,
  MAX_PAGES,
  searchTermOf,
  type GroupId,
  type ListCollection,
  type ListKind,
} from './groups'

export const LIST_VIEWS = ['grid', 'table'] as const
export type ListViewMode = (typeof LIST_VIEWS)[number]

/**
 * What a list can be ordered by. Suggested, the default, puts what waits on
 * someone (the reader, or the author) first and the rest newest first; the
 * others order every row by its date or its title.
 */
export const LIST_SORT_KEYS = ['suggested', 'updated', 'title'] as const
export type ListSortKey = (typeof LIST_SORT_KEYS)[number]
export type ListSort = { key: ListSortKey; direction: 'asc' | 'desc' }

/** The orders the sort menu offers, in its order. */
export const SORT_CHOICES: readonly ListSort[] = [
  { key: 'suggested', direction: 'desc' },
  { key: 'updated', direction: 'desc' },
  { key: 'updated', direction: 'asc' },
  { key: 'title', direction: 'asc' },
  { key: 'title', direction: 'desc' },
]

/** The tiers an article list filters by. */
export const TIERS = ['public', 'community'] as const
export type Tier = (typeof TIERS)[number]

/** What a list can be narrowed to: an article's tier; a course's type and cycle. Empty is no filter. */
export type ListFilters = { tier: Tier[]; type: CourseType[]; cycle: number[] }
export type FilterField = keyof ListFilters

/** The filters each list offers, in the order the toolbar shows them. */
export const FILTER_FIELDS: Record<ListCollection, readonly FilterField[]> = {
  articles: ['tier'],
  courses: ['type', 'cycle'],
}

const NO_FILTERS: ListFilters = { tier: [], type: [], cycle: [] }

/**
 * What a list URL holds: the search, the tab (one of the list's own groups),
 * the filters, grid or table, the order, how many pages the list shows, the
 * Show more focus, and the document open in the side panel.
 */
export type ListParams = {
  q: string | null
  show: GroupId | null
  filters: ListFilters
  view: ListViewMode
  sort: ListSort
  page: number
  focus: boolean
  open: number | null
}

export const DEFAULT_PARAMS: ListParams = {
  q: null,
  show: null,
  filters: NO_FILTERS,
  view: 'grid',
  sort: SORT_CHOICES[0]!,
  page: 1,
  focus: false,
  open: null,
}

/** The URL form of an order: the key, with a leading `-` when it runs high to low. Suggested has one direction. */
export const sortParamOf = ({ key, direction }: ListSort) =>
  key === 'suggested' ? key : `${direction === 'desc' ? '-' : ''}${key}`

const sortOfParam = (value: string | undefined): ListSort =>
  SORT_CHOICES.find((choice) => sortParamOf(choice) === value) ?? DEFAULT_PARAMS.sort

/** Whether two orders are the same order. */
export const sameSort = (a: ListSort, b: ListSort) => sortParamOf(a) === sortParamOf(b)

type SearchParams = Record<string, string | string[] | undefined>

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)

/** The page count, from 1 to `MAX_PAGES`; a bad value reads as 1. */
const pageOfParam = (value: string | undefined) => {
  const n = Number(value)
  return value === undefined || value === '' || !Number.isInteger(n) ? 1 : clampPage(n)
}

/** The values of a comma list that `allowed` holds, once each, in the order `allowed` gives. */
const listOf = <T extends string>(value: string | undefined, allowed: readonly T[]): T[] => {
  const asked = new Set((value ?? '').split(','))
  return allowed.filter((candidate) => asked.has(candidate))
}

const COURSE_TYPES = COURSE_TYPE_OPTIONS.map((option) => option.value)

/** The cycle ids of a comma list: whole positive numbers only, once each, in order. */
const idsOf = (value: string | undefined): number[] =>
  [...new Set((value ?? '').split(',').map((id) => recordIdOf(id)))]
    .filter((id): id is number => id !== null)
    .sort((a, b) => a - b)

const filtersOf = (searchParams: SearchParams, collection: ListCollection): ListFilters => {
  const offered = new Set(FILTER_FIELDS[collection])
  return {
    tier: offered.has('tier') ? listOf(first(searchParams.tier), TIERS) : [],
    type: offered.has('type') ? listOf(first(searchParams.type), COURSE_TYPES) : [],
    cycle: offered.has('cycle') ? idsOf(first(searchParams.cycle)) : [],
  }
}

/** Whether any filter narrows the list. */
export const filtered = (filters: ListFilters) =>
  filters.tier.length + filters.type.length + filters.cycle.length > 0

/** The search text of a request without control characters (a null byte stops a Postgres `like`); white space becomes one space. */
const printable = (raw: string | undefined) =>
  (raw ?? '').replace(/\s+/g, ' ').replace(/\p{Cc}/gu, '')

/**
 * The list params of a request, each parsed to a fixed value set. `q` is the
 * term the search runs on (`searchTermOf`), so the field shows what was
 * searched. A tab is one of the groups of the reader's list kind, and a
 * filter one the collection offers.
 */
export const parseListParams = (
  searchParams: SearchParams,
  kind: ListKind,
  collection: ListCollection,
): ListParams => {
  const view = first(searchParams.view)
  return {
    q: searchTermOf(printable(first(searchParams.q))),
    show: groupOfKind(kind, first(searchParams.show)),
    filters: filtersOf(searchParams, collection),
    view: LIST_VIEWS.find((mode) => mode === view) ?? DEFAULT_PARAMS.view,
    sort: sortOfParam(first(searchParams.sort)),
    page: pageOfParam(first(searchParams.page)),
    focus: first(searchParams.focus) === 'more',
    open: recordIdOf(first(searchParams.open) ?? ''),
  }
}

/**
 * The one place that builds a list URL: the locale prefix (`localePrefix`
 * is `always`), then each param that is not its default, in a fixed order.
 */
export const hrefOf = (path: string, params: ListParams, locale: Locale): string => {
  const query = new URLSearchParams()
  if (params.q !== null) query.set('q', params.q)
  if (params.show !== null) query.set('show', params.show)
  for (const field of ['tier', 'type', 'cycle'] as const)
    if (params.filters[field].length) query.set(field, params.filters[field].join(','))
  if (params.view !== DEFAULT_PARAMS.view) query.set('view', params.view)
  if (!sameSort(params.sort, DEFAULT_PARAMS.sort)) query.set('sort', sortParamOf(params.sort))
  if (params.page > 1) query.set('page', String(params.page))
  if (params.focus) query.set('focus', 'more')
  if (params.open !== null) query.set('open', String(params.open))
  const search = query.toString()
  return `/${locale}${path}${search ? `?${search}` : ''}`
}

/** What a new search keeps from this list, as form fields: the tab, the filters, the view and the order, each only when it is not the default. */
export const searchKeeps = (params: ListParams): Record<string, string | null> => {
  const query = new URL(
    hrefOf('', { ...params, q: null, page: 1, focus: false, open: null }, 'en'),
    'http://x',
  ).searchParams
  return Object.fromEntries(
    ['show', 'tier', 'type', 'cycle', 'view', 'sort'].map((name) => [name, query.get(name)]),
  )
}

/** The toolbar shows above 6 rows, and also under a search, a tab or a filter so the reader can go back (Deviation 18). */
export const controlsShown = (total: number, params: ListParams): boolean =>
  total > 6 ||
  (total > 0 && (params.q !== null || params.show !== null || filtered(params.filters)))

/** The page count Show more asks for, or null when the list already shows `MAX_PAGES`. */
export const nextPage = (params: ListParams): number | null =>
  params.page < MAX_PAGES ? params.page + 1 : null

/** What ends a list that has more rows: Show more, or the cap line that fits the reader's search. */
export const moreKindOf = (params: ListParams): 'link' | 'pageCap' | 'pageCapSearch' => {
  if (nextPage(params) !== null) return 'link'
  return params.q !== null ? 'pageCapSearch' : 'pageCap'
}
