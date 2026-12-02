import type { Metadata } from 'next'

import { localeOf } from '@/i18n/routing'
import { ReviewPage, reviewMetadata } from '@/portal/review/review-page'

type Props = { params: Promise<{ locale: string; collection: string; id: string }> }

export const generateMetadata = (): Promise<Metadata> => reviewMetadata()

export default async function ReviewPaneRoute({ params }: Props) {
  const { locale, collection, id } = await params
  return <ReviewPage locale={localeOf(locale)} target={{ collection, id }} />
}
