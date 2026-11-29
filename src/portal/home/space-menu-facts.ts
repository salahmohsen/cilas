import type { Payload } from 'payload'

import type { Locale } from '@/i18n/routing'
import { aiButtonsOn } from '@/lib/ai-buttons'
import { pageSiteSettings } from '@/lib/site-settings'
import { spaceMenuPages, type SpaceMenuFacts } from '@/lib/space-menu'
import { memberships } from '@/lib/spaces'
import type { mySpaces } from '@/lib/spaces-data'
import type { User } from '@/payload-types'

/**
 * What each of the reader's spaces offers in its menu, by space id, by the
 * rules of the space page. One read of the roles and one of Site settings for
 * all the tiles.
 */
export const spaceMenuFacts = async (
  payload: Payload,
  user: User,
  spaces: Awaited<ReturnType<typeof mySpaces>>,
  locale: Locale,
): Promise<Map<number, SpaceMenuFacts>> => {
  const rows = [...spaces.communities, ...spaces.cohorts, ...spaces.courses]
  const [roles, site] = await Promise.all([
    memberships(
      payload,
      user,
      rows.map((row) => row.space),
    ),
    pageSiteSettings(payload),
  ])
  return new Map(
    rows.map(({ space, courseSlug }, index) => [
      space.id,
      {
        moderator: roles[index]!.role === 'moderator',
        ...spaceMenuPages(courseSlug, aiButtonsOn(site, space), locale),
      },
    ]),
  )
}
