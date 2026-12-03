import type { Metadata } from 'next'
import { NextIntlClientProvider, type AbstractIntlMessages } from 'next-intl'
import { getMessages, getTranslations } from 'next-intl/server'

import { env } from '@/env'
import { APPLICANTS_MESSAGES, scopedMessages } from '@/i18n/scoped-messages'
import { currentReader } from '@/lib/reader'
import { ApplicantsPreview } from '@/portal/applicants/applicants-preview'
import { requireApplicantsNextPreview } from '@/portal/applicants/preview-gate'

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

export async function generateMetadata(): Promise<Metadata> {
  // The gate does not depend on the order in which Next runs the page and its metadata.
  requireApplicantsNextPreview(await currentReader(), env.PORTAL_APPLICANTS_NEXT)
  const t = await getTranslations('Portal.applicants')
  return { title: t('metaTitle'), robots: { index: false } }
}

/** The Applicants board on sample data, behind `PORTAL_APPLICANTS_NEXT`. No page links to it. */
export default async function ApplicantsRoute({ searchParams }: Props) {
  requireApplicantsNextPreview(await currentReader(), env.PORTAL_APPLICANTS_NEXT)
  const { as, density, application, email } = await searchParams
  // A nested provider replaces the root's words, so the words of the pending toasts and of
  // the read-only application form come along.
  const all = await getMessages()
  const messages = {
    Portal: {
      ...(scopedMessages(all, APPLICANTS_MESSAGES).Portal as object),
      pending: (all.Portal as AbstractIntlMessages).pending,
    },
    Forms: all.Forms as AbstractIntlMessages,
  }
  return (
    <NextIntlClientProvider messages={messages}>
      <ApplicantsPreview
        now={new Date().toISOString()}
        initialViewer={as === 'fellow' ? 'fellow' : 'admin'}
        initialDensity={density === 'stress' ? 'stress' : 'standard'}
        initialApplication={Number(application) || null}
        emailFails={email === 'fail'}
      />
    </NextIntlClientProvider>
  )
}
