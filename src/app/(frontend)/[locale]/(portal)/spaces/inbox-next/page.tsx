import type { Metadata, Viewport } from 'next'
import { getTranslations } from 'next-intl/server'

import { env } from '@/env'
import { localeOf } from '@/i18n/routing'
import { currentReader } from '@/lib/reader'
import { createFixtureSource } from '@/portal/one-inbox/fixture-source'
import { InboxSkeleton } from '@/portal/one-inbox/inbox-skeleton'
import { OneInbox } from '@/portal/one-inbox/one-inbox'
import { requireInboxNextPreview } from '@/portal/one-inbox/preview-gate'
import { previewParams } from '@/portal/one-inbox/preview-params'

type Props = {
  params: Promise<{ locale: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

// The on-screen keyboard of a phone shrinks the page, so it does not cover the message box.
export const viewport: Viewport = { interactiveWidget: 'resizes-content' }

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Portal.oneInbox')
  return { title: t('metaTitle'), robots: { index: false } }
}

/** The new One Inbox on sample data, behind `PORTAL_INBOX_NEXT`. No page links to it. */
export default async function InboxNextRoute({ params, searchParams }: Props) {
  const reader = await currentReader()
  requireInboxNextPreview(reader, env.PORTAL_INBOX_NEXT)
  const [{ locale }, query] = await Promise.all([params, searchParams])
  const { side, scenario, loading } = previewParams(query)
  if (loading) return <InboxSkeleton />
  const data = await createFixtureSource({
    locale: localeOf(locale),
    side,
    scenario,
    now: new Date(),
  }).load()
  // New data is a new Inbox: what the reader did to the old data goes with it.
  return <OneInbox key={`${side}:${scenario}:${data.now}`} data={data} />
}
