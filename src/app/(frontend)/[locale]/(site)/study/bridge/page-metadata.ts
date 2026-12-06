import type { BridgeYear } from '@/api/programmes.api'
import { buildPageMetadata, seoValues } from '@/lib/seo'

/**
 * A Bridge year's page metadata: the SEO tab's words, else the programme's
 * title, tagline and cover. `title` and `description` are the page's own words
 * for what the year leaves empty.
 */
export const bridgePageMetadata = (
  year: Pick<BridgeYear, 'programme' | 'cover'> | null,
  {
    path,
    locale,
    title,
    description,
  }: { path: string; locale: string; title?: string; description?: string },
) =>
  buildPageMetadata({
    ...seoValues(year?.programme.meta, {
      title: year?.programme.title ?? title,
      description: year?.programme.tagline || description,
      image: year?.cover,
    }),
    path,
    locale,
  })
