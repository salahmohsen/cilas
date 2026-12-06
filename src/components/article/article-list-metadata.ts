import { articleListPath, type articleListSelection } from '@/lib/articles'
import { buildPageMetadata, seoValues } from '@/lib/seo'
import type { Publication } from '@/payload-types'
import type { Metadata } from 'next'

/**
 * The article index's metadata. A Publication's tab is its public page, so
 * there the SEO fields of the Publication come before the index's own words.
 */
export const articleListMetadata = (
  { page, publication: slug }: ReturnType<typeof articleListSelection>,
  publication: Pick<Publication, 'meta'> | undefined,
  { locale, title, description }: { locale: string; title: string; description: string },
) => {
  const { openGraph, twitter, ...metadata } = buildPageMetadata({
    ...seoValues(publication?.meta, { title, description }),
    path: articleListPath(page, slug),
    locale,
  })
  return {
    ...metadata,
    // Share tags only for an editor's image: without one the site's card stays.
    ...(openGraph?.images ? { openGraph, twitter } : {}),
    ...(slug ? { robots: { index: false } } : {}),
  } satisfies Metadata
}
