import type { Metadata, Viewport } from 'next'
import config from '@payload-config'
import { NextIntlClientProvider, type AbstractIntlMessages } from 'next-intl'
import { getMessages, getTranslations } from 'next-intl/server'
import { redirect } from 'next/navigation'
import { getPayload } from 'payload'

import { localeOf } from '@/i18n/routing'
import { INBOX_MESSAGES, portalShellMessages, scopedMessages } from '@/i18n/scoped-messages'
import { currentReader } from '@/lib/reader'
import { INBOX_PATH } from '@/lib/reviewed-collections'
import { ownerMoveAction } from '@/portal/document/owner-actions'
import { OneInbox } from '@/portal/one-inbox/one-inbox'
import { createPayloadSource } from '@/portal/one-inbox/payload-source'

type Props = { params: Promise<{ locale: string }> }

// The on-screen keyboard of a phone shrinks the page, so it does not cover the message box.
export const viewport: Viewport = { interactiveWidget: 'resizes-content' }

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Portal.oneInbox')
  return { title: t('metaTitle'), robots: { index: false } }
}

/** The Inbox: the reader's review threads, applicants and updates. `?item=` opens one thread. */
export default async function InboxRoute({ params }: Props) {
  const [{ locale }, user] = await Promise.all([params, currentReader()])
  if (!user) redirect(`/${locale}/login?next=${encodeURIComponent(`/${locale}${INBOX_PATH}`)}`)
  // The words of this page reach the client only here (see `scoped-messages.ts`). A nested
  // provider replaces the root's words, so the pending toasts' words come along.
  const all = await getMessages()
  const messages = {
    Portal: {
      ...(scopedMessages(all, INBOX_MESSAGES).Portal as object),
      ...(portalShellMessages(all) as object),
    },
    Notifications: {
      kinds: (all.Notifications as AbstractIntlMessages).kinds as AbstractIntlMessages,
    },
  }
  const data = await createPayloadSource({
    payload: await getPayload({ config }),
    user,
    locale: localeOf(locale),
    now: new Date(),
  }).load()
  return (
    <NextIntlClientProvider messages={messages}>
      <OneInbox data={data} act={ownerMoveAction} />
    </NextIntlClientProvider>
  )
}
