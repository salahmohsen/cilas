import { BRIDGE_PATH } from '@/lib/paths'
import { localeOf } from '@/i18n/routing'
import { CAIRO } from '@/lib/cairo-day'
import { resolveApplicationTarget } from '@/forms/application-target'
import config from '@payload-config'
import type { Metadata } from 'next'
import { getFormatter, getTranslations } from 'next-intl/server'
import { notFound } from 'next/navigation'
import { getPayload } from 'payload'

import { getBridgeYear } from '@/api/programmes.api'
import { RenderedForm } from '@/components/forms/rendered-form'
import { ApplyShell } from '@/components/forms/apply-shell'
import { isQuestion } from '@/forms/question-name'
import { numberingSystemOf } from '@/lib/digits'

type Props = { params: Promise<{ locale: string }> }

// Open or closed follows today's date, so rebuild hourly.
export const revalidate = 3600

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'Apply' })
  return { title: t('metaTitle'), robots: { index: false } }
}

/**
 * Applying to the current Bridge year through its form. When applications
 * are closed the questions stay, to be read, so people can prepare.
 */
export default async function ApplyPage({ params }: Props) {
  const { locale } = await params
  const lang = localeOf(locale)
  const [t, tc, tStudy, format] = await Promise.all([
    getTranslations('Apply'),
    getTranslations('Course'),
    getTranslations('Study'),
    getFormatter(),
  ])
  const payload = await getPayload({ config })
  const year = await getBridgeYear(payload, lang)
  if (!year) notFound()
  const { registration, formId, open, submitTarget } = resolveApplicationTarget({
    kind: 'programmes',
    target: year.programme,
  })
  if (!formId || !submitTarget) notFound()

  const form = await payload.findByID({
    collection: 'forms',
    id: formId,
    depth: 1,
    locale: lang,
    fallbackLocale: 'en',
  })

  const deadline = registration?.deadline
    ? format.dateTime(new Date(registration.deadline), {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: CAIRO,
        numberingSystem: numberingSystemOf(locale),
      })
    : null

  const title = year.programme.title
  const about = { title, href: BRIDGE_PATH, back: t('backToProgramme', { title }) }
  return (
    <ApplyShell
      about={about}
      crumbs={[
        { label: tStudy('title'), href: '/study' },
        { label: about.title, href: BRIDGE_PATH },
      ]}
      description={form.description}
      fields={form.fields}
      notes={<p>{t('scholarship')}</p>}
      open={open}
      questions={(form.fields ?? []).filter(isQuestion).length}
      status={
        open
          ? deadline
            ? t('deadline', { date: deadline })
            : tc('open')
          : t('closed', { year: about.title, date: deadline ?? '' })
      }
      title={t('title')}
    >
      {/* The questions are written in English, so they read left to right on either page. */}
      <RenderedForm
        analytics={{ kind: 'programme', id: 'bridge' }}
        back={{ href: BRIDGE_PATH, label: about.back }}
        disabled={!open}
        form={form}
        lang="en"
        target={submitTarget}
      />
    </ApplyShell>
  )
}
