'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'

import { Pagination } from '@/components/arc/pagination/pagination'
import { localDigits } from '@/lib/digits'

/** The past events' pages: links, so they work without JavaScript, and the chosen kind kept. */
export function EventsPagination({
  page,
  pageCount,
  type,
}: {
  page: number
  pageCount: number
  type?: string
}) {
  const t = useTranslations('Articles.grid')
  const locale = useLocale()
  const router = useRouter()
  const href = (n: number) => {
    const query = new URLSearchParams()
    if (type) query.set('type', type)
    if (n > 1) query.set('page', String(n))
    return `/${locale}/events${query.size ? `?${query}` : ''}#past-events`
  }
  return (
    // Pages run left to right in either language, as on `/study`.
    <div className="pub-study-pagination border-t border-pub-rule" dir="ltr">
      <Pagination
        formatNumber={(n) => localDigits(n, locale)}
        getPageHref={href}
        label={t('pagination')}
        nextLabel={t('nextPage')}
        onPageChange={(n) => router.push(href(n))}
        page={page}
        pageCount={pageCount}
        pageLabel={(n) => t('page', { n })}
        previousLabel={t('previousPage')}
      />
    </div>
  )
}
