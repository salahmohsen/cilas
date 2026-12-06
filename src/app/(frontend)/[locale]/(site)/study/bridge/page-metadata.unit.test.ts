import { describe, expect, it } from 'vitest'

import type { BridgeYear } from '@/api/programmes.api'

import { bridgePageMetadata } from './page-metadata'

const picture = (url: string) => ({ id: 1, url })
const yearWith = (meta: object | null) =>
  ({
    programme: { title: 'Bridge 2025–2026', tagline: 'A year of the liberal arts', meta },
    cover: picture('/media/cover.webp'),
  }) as unknown as BridgeYear

const page = {
  path: '/study/bridge',
  locale: 'ar',
  title: 'The Bridge',
  description: 'The year-long programme',
}

describe('the metadata of a Bridge page', () => {
  it("shows the editor's SEO title, description and image", () => {
    const year = yearWith({
      title: 'Join the Bridge',
      description: 'Apply by September.',
      image: picture('/media/share.webp'),
    })

    expect(bridgePageMetadata(year, page)).toEqual({
      title: 'Join the Bridge',
      description: 'Apply by September.',
      alternates: {
        canonical: '/ar/study/bridge',
        languages: {
          en: '/en/study/bridge',
          ar: '/ar/study/bridge',
          'x-default': '/en/study/bridge',
        },
      },
      openGraph: {
        title: 'Join the Bridge',
        description: 'Apply by September.',
        images: [{ url: '/media/share.webp' }],
      },
      twitter: { card: 'summary_large_image', images: ['/media/share.webp'] },
    })
  })

  it.each([
    ['no SEO tab values', null],
    ['empty SEO fields', { title: '', description: '', image: null }],
  ])("keeps the programme's own title, tagline and cover with %s", (_, meta) => {
    expect(bridgePageMetadata(yearWith(meta), page)).toMatchObject({
      title: 'Bridge 2025–2026',
      description: 'A year of the liberal arts',
      openGraph: { images: [{ url: '/media/cover.webp' }] },
      twitter: { images: ['/media/cover.webp'] },
    })
  })

  it("uses the page's own words while no year is published", () => {
    expect(bridgePageMetadata(null, page)).toMatchObject({
      title: 'The Bridge',
      description: 'The year-long programme',
    })
  })

  it('takes each field on its own', () => {
    expect(
      bridgePageMetadata(yearWith({ description: 'Apply by September.' }), page),
    ).toMatchObject({
      title: 'Bridge 2025–2026',
      description: 'Apply by September.',
      openGraph: { images: [{ url: '/media/cover.webp' }] },
    })
  })
})
