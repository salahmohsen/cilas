import { readFile } from 'node:fs/promises'

import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { getPublicationSeo } from '@/api/articles.api'
import { articleListMetadata } from '@/components/article/article-list-metadata'
import config from '@/payload.config'
import type { Media } from '@/payload-types'

import { createTracker, uniq } from '../../testing/payload.fixture'

let payload: Payload
const { track, cleanup } = createTracker()
let picture: Media
const published = uniq('seo-published')
const draft = uniq('seo-draft')

const publication = async (slug: string, status: 'draft' | 'published') =>
  track(
    'publications',
    await payload.create({
      collection: 'publications',
      data: {
        title: slug,
        slug,
        kind: 'essay_collection',
        meta: { title: `SEO ${slug}`, image: picture.id },
        _status: status,
      },
      overrideAccess: true,
    }),
  )

beforeAll(async () => {
  payload = await getPayload({ config })
  const data = await readFile(new URL('../../testing/files/pixel.png', import.meta.url))
  picture = track(
    'media',
    await payload.create({
      collection: 'media',
      data: { alt: 'Share picture' },
      file: { name: `${uniq('share')}.png`, mimetype: 'image/png', data, size: data.length },
      overrideAccess: true,
    }),
  )
  await publication(published, 'published')
  await publication(draft, 'draft')
})

afterAll(async () => {
  await cleanup(payload)
  await payload.destroy()
})

describe("a Publication's SEO fields", () => {
  it("put the editor's image in the share tags of its tab", async () => {
    const found = await getPublicationSeo(payload, published, 'en')
    const metadata = articleListMetadata({ page: 1, publication: published }, found, {
      locale: 'en',
      title: 'Articles',
      description: 'Writing from CILAS',
    })

    expect(metadata).toMatchObject({
      title: `SEO ${published}`,
      openGraph: { images: [{ url: picture.url }] },
      twitter: { images: [picture.url] },
    })
  })

  it('stay hidden from a visitor while the Publication is a draft', async () => {
    expect(await getPublicationSeo(payload, draft, 'en')).toBeUndefined()
  })
})
