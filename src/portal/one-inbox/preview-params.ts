import type { FixtureScenario } from './fixture-source'
import type { Side } from './types'

type Query = Record<string, string | string[] | undefined>

/**
 * What the preview shows, from the address: `?as=owner` for the owner's side,
 * and `?state=empty`, `error` or `loading` for those states.
 */
export const previewParams = (
  query: Query,
): { side: Side; scenario: FixtureScenario; loading: boolean } => ({
  side: query.as === 'owner' ? 'owner' : 'admin',
  scenario: query.state === 'empty' || query.state === 'error' ? query.state : 'normal',
  loading: query.state === 'loading',
})
