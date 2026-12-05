/**
 * Where a signed-out reader of the applicants board goes after signing in: the board, with
 * the parameters a shared address may hold and nothing else. The proxy, the page and the
 * portal layout share it. Pure, so the proxy can import it.
 */
import { PORTAL_PATH } from '@/lib/portal-path'

import { filtersFromQuery, PARAM } from './query'

/** The request header the proxy sets: a layout cannot read its address. */
export const SIGN_IN_TARGET_HEADER = 'x-cilas-sign-in-target'

const ID = /^\d+$/
/** One id, or several of a filter that holds more than one value. */
const IDS = /^\d+(,\d+)*$/
const ALLOWED = {
  application: ID,
  course: IDS,
  programme: IDS,
  choice: /^(course|programme):\d+$/,
}

const BOARD = new RegExp(`^/(en|ar)${PORTAL_PATH}/applicants/?$`)

/** A page's `searchParams` as an address reads them: `get` returns the first of a repeated name. */
export const queryOf = (query: Record<string, string | string[] | undefined>) =>
  new URLSearchParams(
    Object.entries(query).flatMap(([name, value]) =>
      [value ?? []].flat().map((one) => [name, one]),
    ),
  )

/** The target for an address of the board, or null for any other path. */
export const applicantsTarget = (pathname: string, query: URLSearchParams): string | null => {
  const locale = BOARD.exec(pathname)?.[1]
  if (!locale) return null
  const kept = new URLSearchParams()
  for (const [name, allowed] of Object.entries(ALLOWED)) {
    const value = query.get(name)
    if (value && allowed.test(value)) kept.set(name, value)
  }
  // The filters, as the board reads them. It checks the cycle against its own list later.
  const cycle = Number(query.get(PARAM.cycle))
  const filters = filtersFromQuery(query, Number.isInteger(cycle) && cycle > 0 ? [cycle] : [])
  if (filters.query) kept.set(PARAM.query, filters.query)
  if (filters.reductions.length) kept.set(PARAM.reduction, filters.reductions.join(','))
  if (filters.cycle !== null) kept.set(PARAM.cycle, String(filters.cycle))
  if (filters.group !== 'status') kept.set(PARAM.group, filters.group)
  const path = `/${locale}${PORTAL_PATH}/applicants`
  return kept.size ? `${path}?${kept.toString().replace(/%2C/g, ',')}` : path
}
