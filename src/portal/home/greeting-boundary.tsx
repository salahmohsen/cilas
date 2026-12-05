'use client'

import { catchError } from 'next/error'
import { useTranslations } from 'next-intl'

import { GreetingHeading } from './greeting-heading'

/** If the greeting's read fails, the page keeps its "Hello." and the cards stay. */
export const GreetingBoundary = catchError(function GreetingFallback() {
  const t = useTranslations('Portal.home')
  return <GreetingHeading greeting={t('greeting')} />
})
