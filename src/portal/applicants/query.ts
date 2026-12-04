import type { Filters, ReductionFilter } from './model'

/** Writes the page's query without a navigation, so a reload or a shared address keeps it. */
export function replaceQuery(changes: Record<string, string | null>) {
  const url = new URL(window.location.href)
  for (const [name, value] of Object.entries(changes)) {
    if (value === null) url.searchParams.delete(name)
    else url.searchParams.set(name, value)
  }
  window.history.replaceState(null, '', url)
}

/** The names the board's filters take in the page's address. The course and programme ids are `DeepLink`'s. */
const PARAM = { query: 'q', reduction: 'fee', cycle: 'cycle', group: 'group' } as const

export type GroupBy = 'status' | 'course'

/** The filters an address names, beyond the course or programme. An unknown value changes nothing. */
export function filtersFromQuery(params: URLSearchParams, cycles: readonly number[]) {
  const fee = params.get(PARAM.reduction)
  const cycle = Number(params.get(PARAM.cycle))
  return {
    query: params.get(PARAM.query) ?? '',
    reduction: fee === 'needs' || fee === 'full' ? (fee as ReductionFilter) : null,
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
  const [kind, id] = filters.subject?.split(':') ?? []
  replaceQuery({
    course: kind === 'course' ? id! : null,
    programme: kind === 'programme' ? id! : null,
    [PARAM.query]: filters.query || null,
    [PARAM.reduction]: filters.reduction,
    [PARAM.cycle]:
      filters.cycle === null || (filters.cycle === activeCycle && !linked)
        ? null
        : String(filters.cycle),
  })
}

export const replaceGroup = (group: GroupBy) =>
  replaceQuery({ [PARAM.group]: group === 'status' ? null : group })
