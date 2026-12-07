import { describe, expect, it } from 'vitest'

import { pathOf } from '@/lib/paths'
import { pageAlternates, SEO_COLLECTIONS, seoDefaults, seoValues } from '@/lib/seo'
import { sitemapEntries } from '@/lib/sitemap'
import { articleListSelection } from '@/lib/articles'
import type { Article, Media } from '@/payload-types'
import { lexical } from '../../seed/seed.utils'

const long = 'word '.repeat(60).trim()

describe('public URL metadata', () => {
  it('keeps article canonicals and the displayed page together for invalid pages and filters', () => {
    const articles = Array.from({ length: 17 }, (_, id) => ({ id }) as Article)
    expect(articleListSelection(articles, { page: 999 })).toEqual({
      page: 2,
      publication: undefined,
    })
    expect(articleListSelection(articles, { page: Infinity })).toEqual({
      page: 1,
      publication: undefined,
    })
    expect(articleListSelection(articles, { page: 1.5, publication: 'missing' })).toEqual({
      page: 1,
      publication: undefined,
    })
    expect(articleListSelection(articles, { page: 999, publication: 'other' })).toEqual({
      page: 2,
      publication: 'other',
    })
  })
  it('agrees with the sitemap in both languages, including the default', () => {
    const origin = 'https://ci-las.org'
    const pages = [{ path: '' }, { path: '/events/reading-group' }]
    const entries = sitemapEntries(origin, pages)
    for (const { path } of pages) {
      for (const locale of ['en', 'ar']) {
        const metadata = pageAlternates(path, locale)!
        const canonical = new URL(String(metadata.canonical), origin).href
        const sitemap = entries.find((entry) => entry.url === canonical)!
        const languages = Object.fromEntries(
          Object.entries(metadata.languages!).map(([language, url]) => [
            language,
            new URL(String(url), origin).href,
          ]),
        )
        expect(sitemap.alternates?.languages).toEqual(languages)
      }
    }
  })

  it('preserves pagination on each locale rather than pointing page two at page one', () => {
    expect(pageAlternates('/study?page=2', 'ar')).toEqual({
      canonical: '/ar/study?page=2',
      languages: {
        en: '/en/study?page=2',
        ar: '/ar/study?page=2',
        'x-default': '/en/study?page=2',
      },
    })
  })
})

describe('pathOf', () => {
  it('places courses under /study', () => {
    expect(pathOf('courses', { slug: 'writing-the-self' })).toBe('/study/writing-the-self')
  })

  it('is null for collections without a page yet, or without a slug', () => {
    expect(pathOf('programmes', { slug: 'bridge' })).toBeNull()
    expect(pathOf('courses', { slug: null })).toBeNull()
  })
})

describe('seoDefaults', () => {
  it('covers the collections the spec lists', () => {
    expect(SEO_COLLECTIONS).toEqual([
      'courses',
      'cycles',
      'programmes',
      'publications',
      'articles',
      'events',
    ])
  })

  it('takes a course title, subtitle and cover', () => {
    expect(
      seoDefaults('courses', {
        title: 'Writing the Self',
        subtitle: 'Diaries, letters, confessions.',
        cover_image: 12,
      }),
    ).toEqual({
      title: 'Writing the Self · CILAS',
      description: 'Diaries, letters, confessions.',
      image: 12,
    })
  })

  it("falls back to a course's subtitle, and reads a populated cover", () => {
    expect(
      seoDefaults('courses', { title: 'X', subtitle: 'Sub', cover_image: { id: 4 } }),
    ).toMatchObject({ description: 'Sub', image: 4 })
  })

  it("uses the opening of an article's body", () => {
    expect(
      seoDefaults('articles', { title: 'On Ignorance', body: lexical('First line of the essay.') }),
    ).toMatchObject({ description: 'First line of the essay.' })
  })

  it.each([
    ['courses', 'description'],
    ['articles', 'body'],
    ['events', 'description'],
  ] as const)('takes a %s subtitle before its %s, and skips a blank one', (collection, field) => {
    const doc = { title: 'X', [field]: lexical('The main text.') }
    expect(seoDefaults(collection, { ...doc, subtitle: 'The line under the title' })).toMatchObject(
      { description: 'The line under the title' },
    )
    expect(seoDefaults(collection, { ...doc, subtitle: '   ' })).toMatchObject({
      description: 'The main text.',
    })
  })

  it('cuts a long description at a word, with an ellipsis', () => {
    const { description } = seoDefaults('publications', { title: 'P', subtitle: long })
    expect(description!.length).toBeLessThanOrEqual(160)
    expect(description).toMatch(/word…$/)
  })

  it('leaves out what a document lacks', () => {
    expect(seoDefaults('cycles', { title: 'Spring 2026, Cairo' })).toEqual({
      title: 'Spring 2026, Cairo · CILAS',
    })
  })
})

describe('seoValues', () => {
  const picture = (url: string) => ({ id: 1, url }) as Media
  const own = { title: 'Own title', description: 'Own words', image: picture('/own.webp') }

  it("puts the editor's title, description and image first", () => {
    const meta = { title: 'Written', description: 'By hand', image: picture('/seo.webp') }

    expect(seoValues(meta, own)).toEqual({
      title: 'Written',
      description: 'By hand',
      image: '/seo.webp',
    })
  })

  it.each([
    ['empty fields', { title: '', description: '', image: null }],
    ['an image that was not loaded', { image: 9 }],
    ['no SEO tab values', undefined],
  ])("falls back to the page's own with %s", (_, meta) => {
    expect(seoValues(meta, own)).toEqual({
      title: 'Own title',
      description: 'Own words',
      image: '/own.webp',
    })
  })

  it('names no image when neither one was loaded', () => {
    expect(seoValues({ image: 9 }, { title: 'Own title', image: 4 }).image).toBeUndefined()
  })
})
