import type { Metadata } from 'next'
import { NextIntlClientProvider } from 'next-intl'
import { getMessages } from 'next-intl/server'
import { notFound } from 'next/navigation'

import { env } from '@/env'
import { localeOf } from '@/i18n/routing'
import { inboxPageMessages } from '@/i18n/scoped-messages'
import { currentReader } from '@/lib/reader'
import { mayPreviewSessionReview } from '@/lib/session-review-gate'
import { SessionReviewPreview } from '@/portal/one-inbox/session-review-preview'
import { sessionRequestsInbox } from '@/portal/one-inbox/session-requests.fixture'

type Props = { params: Promise<{ locale: string }> }

export const metadata: Metadata = { robots: { index: false } }

/** The Inbox item of a finished course's session changes, on sample data. No page links to it. */
export default async function SessionReviewPreviewRoute({ params }: Props) {
  const [{ locale }, reader] = await Promise.all([params, currentReader()])
  if (!mayPreviewSessionReview(reader, env.PORTAL_SESSION_REVIEW_PREVIEW)) notFound()
  return (
    <NextIntlClientProvider messages={inboxPageMessages(await getMessages())}>
      <SessionReviewPreview data={sessionRequestsInbox(localeOf(locale), new Date())} />
    </NextIntlClientProvider>
  )
}
