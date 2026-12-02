import type { Metadata, Viewport } from 'next'
import config from '@payload-config'
import { NextIntlClientProvider, type AbstractIntlMessages } from 'next-intl'
import { getMessages, getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'

import { env } from '@/env'
import { localeOf } from '@/i18n/routing'
import { INBOX_MESSAGES, scopedMessages } from '@/i18n/scoped-messages'
import { currentReader } from '@/lib/reader'
import { ownerMoveAction } from '@/portal/document/owner-actions'
import { OneInbox } from '@/portal/one-inbox/one-inbox'
import { createPayloadSource } from '@/portal/one-inbox/payload-source'
import { requireInboxNextPreview } from '@/portal/one-inbox/preview-gate'

type Props = { params: Promise<{ locale: string }> }

// The on-screen keyboard of a phone shrinks the page, so it does not cover the message box.
export const viewport: Viewport = { interactiveWidget: 'resizes-content' }

export async function generateMetadata(): Promise<Metadata> {
  // The gate does not depend on the order in which Next runs the page and its metadata.
  requireInboxNextPreview(await currentReader(), env.PORTAL_INBOX_NEXT)
  const t = await getTranslations('Portal.oneInbox')
  return { title: t('metaTitle'), robots: { index: false } }
}

/** The new One Inbox on the signed-in admin's real threads, behind `PORTAL_INBOX_NEXT`. No page links to it. */
export default async function InboxNextRoute({ params }: Props) {
  const reader = await currentReader()
  requireInboxNextPreview(reader, env.PORTAL_INBOX_NEXT)
  const { locale } = await params
  // The words of this page reach the client only here (see `scoped-messages.ts`). A nested
  // provider replaces the root's words, so the pending toasts' words come along.
  const all = await getMessages()
  const messages = {
    Portal: {
      ...(scopedMessages(all, INBOX_MESSAGES).Portal as object),
      pending: (all.Portal as AbstractIntlMessages).pending,
    },
  }
  const data = await createPayloadSource({
    payload: await getPayload({ config }),
    user: reader,
    locale: localeOf(locale),
    now: new Date(),
  }).load()
  return (
    <NextIntlClientProvider messages={messages}>
      <OneInbox data={data} act={ownerMoveAction} />
    </NextIntlClientProvider>
  )
}
