import type { Locale } from '@/i18n/routing'
import { recordIdOf } from '@/lib/record-id'

import {
  clampPage,
  groupOfKind,
  MAX_PAGES,
  PAGED_GROUPS,
  searchTermOf,
  type GroupId,
  type ListKind,
  type PagedGroup,
} from './groups'

export const LIST_VIEWS = ['grid', 'list', 'table'] as const
export type ListViewMode = (typeof LIST_VIEWS)[number]

/** What a list can be ordered by: the date a row shows or its title. */
export const LIST_SORT_KEYS = ['updated', 'title'] as const
export type ListSortKey = (typeof LIST_SORT_KEYS)[number]
export type ListSort = { key: ListSortKey; direction: 'asc' | 'desc' }

/**
 * What a list URL holds: the search, the tab (one of the list's own groups),
 * grid, list or table, the order inside each group, the document open in the
 * side panel, the page count of each paged group, and the Show more focus.
 */
export type ListParams = {
  q: string | null
  show: GroupId | null
  view: ListViewMode
  sort: ListSort
  open: number | null
  pages: Partial<Record<PagedGroup, number>>
  focus: PagedGroup | null
}

export const DEFAULT_PARAMS: ListParams = {
  q: null,
  show: null,
  view: 'grid',
  sort: { key: 'updated', direction: 'desc' },
  open: null,
  pages: {},
  focus: null,
}

/** The URL form of an order: the key, with a leading `-` when it runs high to low. */
export const sortParamOf = ({ key, direction }: ListSort) =>
  `${direction === 'desc' ? '-' : ''}${key}`

const sortOfParam = (value: string | undefined): ListSort => {
  const direction = value?.startsWith('-') ? 'desc' : 'asc'
  const key = LIST_SORT_KEYS.find((candidate) => candidate === value?.replace(/^-/, ''))
  return key ? { key, direction } : DEFAULT_PARAMS.sort
}

const isDefaultSort = (sort: ListSort) => sortParamOf(sort) === sortParamOf(DEFAULT_PARAMS.sort)

/** The URL name of each paged group's page count, in the order a URL writes them. */
const PAGE_PARAM: Record<PagedGroup, string> = {
  published: 'published',
  teachingNow: 'teaching',
  closed: 'closed',
}

type SearchParams = Record<string, string | string[] | undefined>

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)

const groupOfParam = (value: string | undefined) =>
  PAGED_GROUPS.find((group) => PAGE_PARAM[group] === value) ?? null

/** A page count above 1, or nothing: page 1 is the default and never sits in the URL. */
const pageOfParam = (value: string | undefined) => {
  const n = Number(value)
  if (value === undefined || value === '' || !Number.isInteger(n)) return undefined
  const page = clampPage(n)
  return page > 1 ? page : undefined
}

/** The search text of a request without control characters (a null byte stops a Postgres `like`); white space becomes one space. */
const printable = (raw: string | undefined) =>
  (raw ?? '').replace(/\s+/g, ' ').replace(/\p{Cc}/gu, '')

/** The list params of a request, each parsed to a fixed value set. `q` is the term the search runs on (`searchTermOf`), so the field shows what was searched. A tab is one of the groups of the reader's list kind. */
export const parseListParams = (searchParams: SearchParams, kind: ListKind): ListParams => {
  const view = first(searchParams.view)
  const pages: ListParams['pages'] = {}
  for (const group of PAGED_GROUPS) {
    const page = pageOfParam(first(searchParams[PAGE_PARAM[group]]))
    if (page) pages[group] = page
  }
  return {
    q: searchTermOf(printable(first(searchParams.q))),
    show: groupOfKind(kind, first(searchParams.show)),
    view: LIST_VIEWS.find((mode) => mode === view) ?? DEFAULT_PARAMS.view,
    sort: sortOfParam(first(searchParams.sort)),
    open: recordIdOf(first(searchParams.open) ?? ''),
    pages,
    focus: groupOfParam(first(searchParams.focus)),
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
  if (params.view !== DEFAULT_PARAMS.view) query.set('view', params.view)
  if (!isDefaultSort(params.sort)) query.set('sort', sortParamOf(params.sort))
  for (const group of PAGED_GROUPS) {
    const page = params.pages[group]
    if (page && page > 1) query.set(PAGE_PARAM[group], String(page))
  }
  if (params.focus !== null) query.set('focus', PAGE_PARAM[params.focus])
  if (params.open !== null) query.set('open', String(params.open))
  const search = query.toString()
  return `/${locale}${path}${search ? `?${search}` : ''}`
}

/** What a new search keeps from this list, as form fields: the tab, the view and the order, each only when it is not the default. */
export const searchKeeps = (params: ListParams): Record<string, string | null> => ({
  show: params.show,
  view: params.view === DEFAULT_PARAMS.view ? null : params.view,
  sort: isDefaultSort(params.sort) ? null : sortParamOf(params.sort),
})

/** Tabs and search show above 6 rows, and also under a search or a tab so the reader can go back (Deviation 18). */
export const controlsShown = (total: number, params: ListParams): boolean =>
  total > 6 || (total > 0 && (params.q !== null || params.show !== null))

/** The page count Show more asks for, or null when the group already shows `MAX_PAGES`. */
export const nextPages = (params: ListParams, group: PagedGroup): number | null => {
  const page = params.pages[group] ?? 1
  return page < MAX_PAGES ? page + 1 : null
}

/** What ends a paged group that has more rows: Show more, or the cap line that fits the reader's search. */
export const moreKindOf = (
  params: ListParams,
  group: PagedGroup,
): 'link' | 'pageCap' | 'pageCapSearch' => {
  if (nextPages(params, group) !== null) return 'link'
  return params.q !== null ? 'pageCapSearch' : 'pageCap'
}
