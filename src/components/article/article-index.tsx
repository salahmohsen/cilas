'use client'

import { useLocale, useTranslations } from 'next-intl'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useRef, useTransition, type ReactNode } from 'react'

import { Pagination } from '@/components/arc/pagination/pagination'
import { StudyViewToggle } from '@/components/study-view-toggle'
import { articleListPath } from '@/lib/articles'
import { localDigits } from '@/lib/digits'
import { readStudyView, STUDY_VIEW_PARAM, type StudyView } from '@/lib/study-view'

export type ArticleTab = { label: string; slug?: string }

/**
 * The article index under its header, laid out as laravel.com/blog: the
 * publication tabs and the list or grid switch share one bar, then the
 * featured strip (list only) and the page's articles, then the pages. Tabs
 * and pages are links, so the index works and is crawlable without
 * JavaScript; the view changes the URL alone (`?view=grid`), as on `/study`.
 */
export function ArticleIndex({
  tabs,
  publication,
  total,
  page,
  pageCount,
  featured,
  list,
  grid,
}: {
  tabs: ArticleTab[]
  publication?: string
  total: number
  page: number
  pageCount: number
  featured?: ReactNode
  list: ReactNode
  grid: ReactNode
}) {
  const t = useTranslations('Articles')
  const locale = useLocale()
  const router = useRouter()
  const params = useSearchParams()
  const [pending, startTransition] = useTransition()
  const view = readStudyView(params)

  const href = (pageNumber: number, slug: string | undefined) => {
    const path = `/${locale}${articleListPath(pageNumber, slug)}`
    if (view !== 'grid') return path
    return `${path}${path.includes('?') ? '&' : '?'}${STUDY_VIEW_PARAM}=grid`
  }

  // The view is the same page drawn another way: the URL changes, nothing loads.
  const setView = (next: StudyView) => {
    if (next === view) return
    const search = new URLSearchParams(params.toString())
    if (next === 'grid') search.set(STUDY_VIEW_PARAM, next)
    else search.delete(STUDY_VIEW_PARAM)
    const { pathname } = window.location
    window.history.replaceState(null, '', search.size ? `${pathname}?${search}` : pathname)
  }

  const listRef = useRef<HTMLDivElement>(null)
  const goToPage = (next: number) => {
    startTransition(() => router.replace(href(next, publication), { scroll: false }))
    listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <section className="flex flex-col">
      <div className="pub-study-bar pub-article-bar border-y border-pub-rule">
        {tabs.length > 1 ? (
          <nav aria-label={t('filterLabel')} className="pub-article-tabs">
            {tabs.map((tab) => (
              <Link
                aria-current={tab.slug === publication ? 'page' : undefined}
                href={href(1, tab.slug)}
                key={tab.slug ?? ''}
                scroll={false}
              >
                <bdi>{tab.label}</bdi>
              </Link>
            ))}
          </nav>
        ) : null}
        <div className="pub-study-bar-end">
          <p className="font-mono text-(length:--pub-text-xs)/5 whitespace-nowrap text-pub-muted tabular-nums max-sm:hidden">
            {t('count', { count: total })}
          </p>
          <StudyViewToggle onChange={setView} view={view} />
        </div>
      </div>

      <div
        aria-busy={pending || undefined}
        className="scroll-mt-28 transition-opacity duration-150"
        ref={listRef}
        style={{ opacity: pending ? 0.55 : 1 }}
      >
        {view === 'grid' ? (
          grid
        ) : (
          <>
            {featured}
            {list}
          </>
        )}
        {pageCount > 1 ? (
          // Pages run left to right in either language, as on `/study`.
          <div className="pub-study-pagination border-t border-pub-rule" dir="ltr">
            <Pagination
              getPageHref={(n) => href(n, publication)}
              formatNumber={(n) => localDigits(n, locale)}
              label={t('grid.pagination')}
              nextLabel={t('grid.nextPage')}
              onPageChange={goToPage}
              page={page}
              pageCount={pageCount}
              pageLabel={(n) => t('grid.page', { n })}
              previousLabel={t('grid.previousPage')}
            />
          </div>
        ) : null}
      </div>
    </section>
  )
}
