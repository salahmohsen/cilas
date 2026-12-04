import config from '@payload-config'
import type { Metadata } from 'next'
import { NextIntlClientProvider, type AbstractIntlMessages } from 'next-intl'
import { getMessages, getTranslations } from 'next-intl/server'
import { notFound, redirect } from 'next/navigation'
import { getPayload } from 'payload'

import { activeCycleOf, applicantsFor, applicantViewer } from '@/forms/applicants'
import { localeOf } from '@/i18n/routing'
import { APPLICANTS_MESSAGES, scopedMessages } from '@/i18n/scoped-messages'
import { PORTAL_PATH } from '@/lib/portal-path'
import { currentReader } from '@/lib/reader'
import { ApplicantsBoard } from '@/portal/applicants/applicants-board'
import { applicantsTarget } from '@/portal/applicants/sign-in-target'

type Props = {
  params: Promise<{ locale: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

/**
 * An admin, or a Fellow. A signed-out reader logs in first: the layout's own check does
 * not run again on a navigation inside the portal.
 */
async function viewerOrNotFound({ params, searchParams }: Props) {
  const [{ locale }, query, user] = await Promise.all([params, searchParams, currentReader()])
  if (!user) {
    const path = `/${locale}${PORTAL_PATH}/applicants`
    const asked = new URLSearchParams(
      Object.entries(query).flatMap(([name, value]) =>
        typeof value === 'string' ? [[name, value]] : [],
      ),
    )
    const next = applicantsTarget(path, asked) ?? path
    redirect(`/${locale}/login?next=${encodeURIComponent(next)}`)
  }
  const viewer = applicantViewer(user)
  if (!viewer) notFound()
  return viewer
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  // The gate does not depend on the order in which Next runs the page and its metadata.
  await viewerOrNotFound(props)
  const t = await getTranslations('Portal.applicants')
  return { title: t('metaTitle'), robots: { index: false } }
}

const idOf = (value: string | string[] | undefined) => Number(value) || null

/** The applications the reader reviews, as a board. */
export default async function ApplicantsRoute(props: Props) {
  const { params, searchParams } = props
  const viewer = await viewerOrNotFound(props)
  const [{ locale }, query, payload, all] = await Promise.all([
    params,
    searchParams,
    getPayload({ config }),
    getMessages(),
  ])
  const data = await applicantsFor(payload, viewer, localeOf(locale))
  // A nested provider replaces the root's words, so the words of the pending ring and of
  // the read-only application form come along.
  const messages = {
    Portal: {
      ...(scopedMessages(all, APPLICANTS_MESSAGES).Portal as object),
      pending: (all.Portal as AbstractIntlMessages).pending,
    },
    Forms: all.Forms as AbstractIntlMessages,
  }
  return (
    <NextIntlClientProvider messages={messages}>
      <ApplicantsBoard
        data={data}
        activeCycle={await activeCycleOf(payload, data.applications)}
        admin={viewer.kind === 'admin'}
        now={new Date().toISOString()}
        initial={{
          application: idOf(query.application),
          course: idOf(query.course),
          programme: idOf(query.programme),
          choice: typeof query.choice === 'string' ? query.choice : null,
        }}
      />
    </NextIntlClientProvider>
  )
}
