import { describe, expect, it } from 'vitest'

import type { Article } from '@/payload-types'

import { articleListMetadata } from './article-list-metadata'

const index = { locale: 'en', title: 'Articles', description: 'Writing from CILAS' }

const listedIn = (meta: object | null) => [
  {
    id: 1,
    publications: {
      docs: [{ id: 7, slug: 'pigeon-towers', title: 'Pigeon Towers', meta }],
    },
  } as unknown as Article,
]

const tab = { publication: 'pigeon-towers' }

describe("the metadata of a Publication's tab on the article index", () => {
  it("shows the editor's SEO title, description and image, and stays out of search", () => {
    const articles = listedIn({
      title: 'Pigeon Towers, essays',
      description: 'Five essays.',
      image: { id: 3, url: '/media/towers.webp' },
    })

    expect(articleListMetadata(articles, tab, index)).toEqual({
      title: 'Pigeon Towers, essays',
      description: 'Five essays.',
      alternates: {
        canonical: '/en/articles?publication=pigeon-towers',
        languages: {
          en: '/en/articles?publication=pigeon-towers',
          ar: '/ar/articles?publication=pigeon-towers',
          'x-default': '/en/articles?publication=pigeon-towers',
        },
      },
      openGraph: {
        title: 'Pigeon Towers, essays',
        description: 'Five essays.',
        images: [{ url: '/media/towers.webp' }],
      },
      twitter: { card: 'summary_large_image', images: ['/media/towers.webp'] },
      robots: { index: false },
    })
  })

  it.each([
    ['no SEO tab values', null],
    ['empty SEO fields', { title: '', description: '', image: null }],
  ])("keeps the index's own words and the site's share card with %s", (_, meta) => {
    const metadata = articleListMetadata(listedIn(meta), tab, index)

    expect(metadata).toMatchObject({ title: 'Articles', description: 'Writing from CILAS' })
    expect(metadata).not.toHaveProperty('openGraph')
    expect(metadata).not.toHaveProperty('twitter')
  })

  it("leaves a Publication's words off the unfiltered index", () => {
    const articles = listedIn({ title: 'Pigeon Towers, essays', description: 'Five essays.' })

    expect(articleListMetadata(articles, {}, index)).toMatchObject({
      title: 'Articles',
      description: 'Writing from CILAS',
      alternates: { canonical: '/en/articles' },
    })
    expect(articleListMetadata(articles, {}, index)).not.toHaveProperty('robots')
  })
})
