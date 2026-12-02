import type { Metadata } from 'next'

import { localeOf } from '@/i18n/routing'
import { DocumentPage, documentMetadata } from '@/portal/document/document-page'

type Props = {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = await params
  return documentMetadata('courses', id, localeOf(locale))
}

export default async function CoursesDocumentRoute({ params, searchParams }: Props) {
  const [{ locale, id }, query] = await Promise.all([params, searchParams])
  return <DocumentPage collection="courses" id={id} locale={localeOf(locale)} from={query.from} />
}
