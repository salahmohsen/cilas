import { describe, expect, it } from 'vitest'

import type { Publication } from '@/payload-types'

import { articleListMetadata } from './article-list-metadata'

const index = { locale: 'en', title: 'Articles', description: 'Writing from CILAS' }

const tab = { page: 1, publication: 'pigeon-towers' }

const publicationWith = (meta: object | null) => ({ meta }) as unknown as Publication

describe("the metadata of a Publication's tab on the article index", () => {
  it("shows the editor's SEO title, description and image, and stays out of search", () => {
    const publication = publicationWith({
      title: 'Pigeon Towers, essays',
      description: 'Five essays.',
      image: { id: 3, url: '/media/towers.webp' },
    })

    expect(articleListMetadata(tab, publication, index)).toEqual({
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
    const metadata = articleListMetadata(tab, publicationWith(meta), index)

    expect(metadata).toMatchObject({ title: 'Articles', description: 'Writing from CILAS' })
    expect(metadata).not.toHaveProperty('openGraph')
    expect(metadata).not.toHaveProperty('twitter')
  })

  it('leaves the unfiltered index in search, with its own words', () => {
    const metadata = articleListMetadata({ page: 1, publication: undefined }, undefined, index)

    expect(metadata).toMatchObject({
      title: 'Articles',
      description: 'Writing from CILAS',
      alternates: { canonical: '/en/articles' },
    })
    expect(metadata).not.toHaveProperty('robots')
  })
})
