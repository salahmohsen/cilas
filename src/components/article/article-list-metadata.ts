import { articleListPath, articleListSelection, publicationOf } from '@/lib/articles'
import { buildPageMetadata, seoValues } from '@/lib/seo'
import type { Article } from '@/payload-types'
import type { Metadata } from 'next'

/**
 * The article index's metadata. A Publication's tab is its public page, so
 * there the SEO fields of the Publication come before the index's own words.
 */
export const articleListMetadata = (
  articles: Article[],
  selected: { publication?: string; page?: string },
  { locale, title, description }: { locale: string; title: string; description: string },
) => {
  const selection = articleListSelection(articles, selected)
  const publication = articles
    .map(publicationOf)
    .find((candidate) => candidate && candidate.slug === selection.publication)
  const { openGraph, twitter, ...metadata } = buildPageMetadata({
    ...seoValues(publication?.meta, { title, description }),
    path: articleListPath(selection.page, selection.publication),
    locale,
  })
  return {
    ...metadata,
    // Share tags only for an editor's image: without one the site's card stays.
    ...(openGraph?.images ? { openGraph, twitter } : {}),
    ...(selection.publication ? { robots: { index: false } } : {}),
  } satisfies Metadata
}
