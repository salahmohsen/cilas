import { subjectKey, type Filters, type Subject } from './model'

/** Writes the page's query without a navigation, so a reload or a shared address keeps it. */
export function replaceQuery(changes: Record<string, string | null>) {
  const url = new URL(window.location.href)
  for (const [name, value] of Object.entries(changes)) {
    if (value === null) url.searchParams.delete(name)
    else url.searchParams.set(name, value)
  }
  window.history.replaceState(null, '', url.href.replace(/%2C/g, ','))
}

/** The names the board's filters take in the page's address. The course and programme ids are `DeepLink`'s. */
export const PARAM = { query: 'q', reduction: 'fee', cycle: 'cycle', group: 'group' } as const

export type GroupBy = 'status' | 'course'

const listed = (value: string | null) => value?.split(',').filter(Boolean) ?? []

/** The `Subject.key`s an address names: `course=1,2` and `programme=3`. */
export const subjectsFromQuery = (params: Pick<URLSearchParams, 'get'>): string[] =>
  (['course', 'programme'] as const).flatMap((kind) =>
    listed(params.get(kind)).flatMap((id) => (Number(id) ? [subjectKey(kind, Number(id))] : [])),
  )

const REDUCTIONS = ['needs', 'full'] as const

/** The filters an address names, beyond the courses and programmes. An unknown value changes nothing. */
export function filtersFromQuery(params: URLSearchParams, cycles: readonly number[]) {
  const fees = listed(params.get(PARAM.reduction))
  const cycle = Number(params.get(PARAM.cycle))
  return {
    query: params.get(PARAM.query) ?? '',
    reductions: REDUCTIONS.filter((value) => fees.includes(value)),
    cycle: cycles.includes(cycle) ? cycle : null,
    group: (params.get(PARAM.group) === 'course' ? 'course' : 'status') as GroupBy,
  }
}

/**
 * Writes every filter. The active cycle is written only beside a linked application, which
 * would otherwise open the board on its own cycle.
 */
export function replaceFilters(filters: Filters, activeCycle: number | null) {
  const linked = new URL(window.location.href).searchParams.has('application')
  const ids = (kind: Subject['kind']) =>
    filters.subjects
      .flatMap((key) => (key.startsWith(`${kind}:`) ? [key.slice(kind.length + 1)] : []))
      .join(',') || null
  replaceQuery({
    course: ids('course'),
    programme: ids('programme'),
    [PARAM.query]: filters.query || null,
    [PARAM.reduction]: filters.reductions.join(',') || null,
    [PARAM.cycle]:
      filters.cycle === null || (filters.cycle === activeCycle && !linked)
        ? null
        : String(filters.cycle),
  })
}

export const replaceGroup = (group: GroupBy) =>
  replaceQuery({ [PARAM.group]: group === 'status' ? null : group })
