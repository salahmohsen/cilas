import config from '@payload-config'
import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { getPayload, type Payload, type Where } from 'payload'

import { RefreshRouteOnSave } from '@/components/RefreshRouteOnSave'
import { RenderedForm } from '@/components/forms/rendered-form'
import { localeOf } from '@/i18n/routing'
import { fullFormPreview } from '@/forms/preview-context'
import { previewWhere } from '@/lib/preview-access'
import type { Form, User } from '@/payload-types'

export const metadata: Metadata = { robots: { index: false, follow: false } }

export default async function FormPreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ form?: string; context?: string; id?: string }>
}) {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })
  const canUpdate = await previewWhere(payload, 'forms', user)
  if (!canUpdate) notFound()

  const query = await searchParams
  const { locale } = await params
  const preview = query.context
    ? await fullFormPreview(payload, user, query.context, Number(query.id), locale)
    : await ownFormPreview(payload, user, canUpdate, query.form, locale)
  if (!preview) notFound()
  const { title, form, application } = preview

  return (
    <div className="pub-form mx-auto w-full max-w-3xl px-4 py-10 sm:px-8 sm:py-14">
      <h1 className="pub-apply-title mb-8!">{title}</h1>
      {/* A remount on save starts the preview over with the saved questions. */}
      <RenderedForm
        key={form.updatedAt}
        form={form}
        application={application}
        lang={localeOf(locale)}
        preview
      />
      <RefreshRouteOnSave />
    </div>
  )
}

async function ownFormPreview(
  payload: Payload,
  user: User | null,
  canUpdate: Where,
  id: string | undefined,
  locale: string,
): Promise<{ title: string; form: Form; application?: undefined } | null> {
  if (!id) return null
  const { docs } = await payload.find({
    collection: 'forms',
    where: { and: [{ id: { equals: id } }, canUpdate] },
    locale: localeOf(locale),
    fallbackLocale: 'en',
    depth: 1,
    limit: 1,
    overrideAccess: false,
    user,
  })
  const form = docs[0]
  return form ? { title: form.title, form } : null
}
