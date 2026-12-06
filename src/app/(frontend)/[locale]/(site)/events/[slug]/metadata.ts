import { getPublicEvent } from '@/api/events.api'
import type { Locale } from '@/i18n/routing'
import { detailPath } from '@/lib/paths'
import { buildPageMetadata, seoDefaults, seoValues } from '@/lib/seo'
import config from '@payload-config'
import type { Metadata } from 'next'
import { getPayload } from 'payload'
import { cache } from 'react'

export const readEvent = cache(async (locale: Locale, slug: string) => {
  const payload = await getPayload({ config })
  return await getPublicEvent(payload, locale, slug)
})

/** The event page's metadata, or null when there is no such public event. Shared with its share card. */
export async function eventMetadata(locale: Locale, slug: string): Promise<Metadata | null> {
  const event = await readEvent(locale, slug)
  if (!event) return null
  const values = seoValues(event.meta, {
    title: event.title,
    description: seoDefaults('events', event as unknown as Record<string, unknown>).description,
    image: event.cover_image,
  })
  const { title, description } = values
  const metadata = buildPageMetadata({
    ...values,
    path: detailPath('events', String(event.slug)),
    locale,
  })
  return {
    ...metadata,
    openGraph: { ...metadata.openGraph, url: detailPath('events', String(event.slug), locale) },
    twitter: { ...metadata.twitter, title, description },
  }
}
