import type { Metadata } from 'next'

import { localeOf } from '@/i18n/routing'
import { ReviewPage, reviewMetadata } from '@/portal/review/review-page'

type Props = { params: Promise<{ locale: string }> }

export const generateMetadata = (): Promise<Metadata> => reviewMetadata()

export default async function ReviewRoute({ params }: Props) {
  const { locale } = await params
  return <ReviewPage locale={localeOf(locale)} target={null} />
}
