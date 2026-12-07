'use client'

import { useLocale, useTranslations } from 'next-intl'
import dynamic from 'next/dynamic'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useRef, useState, useTransition } from 'react'

import type { StudyPage } from '@/api/study-index'
import { EmptyState } from '@/components/arc/empty-state/empty-state'
import {
  FilterToolbar,
  type FilterChip,
  type FilterField,
} from '@/components/arc/filter-toolbar/filter-toolbar'
import { Pagination } from '@/components/arc/pagination/pagination'
import { Skeleton } from '@/components/arc/skeleton/skeleton'
import { CourseRows } from '@/components/course-rows'
import { chosenValues, COURSE_FACETS, readCourseQuery, type CourseFacet } from '@/lib/course-search'
import { StudyViewToggle } from '@/components/study-view-toggle'
import { localDigits } from '@/lib/digits'
import { readStudyView, STUDY_VIEW_PARAM, type StudyView } from '@/lib/study-view'

/** The cards a loading grid shows before the page's own count is known: two rows of four. */
const GRID_SKELETON_CARDS = 8

/** The grid's cards while they come: the card box, a cover's place and lines for the text. */
function StudyGridSkeleton({ count }: { count: number }) {
  return (
    <div aria-hidden className="overflow-hidden">
      <ul className="pub-study-grid" role="list">
        {Array.from({ length: count }, (_, i) => (
          <li className="pub-study-card" key={i}>
            <span className="pub-study-card-media pub-study-card-media-default bg-pub-surface-subtle" />
            <div className="pub-study-card-body">
              <Skeleton lines={3} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** The grid is its own chunk: the list, the default, never loads it. */
const StudyGrid = dynamic(() => import('@/components/study-grid').then((m) => m.StudyGrid), {
  loading: () => <StudyGridSkeleton count={GRID_SKELETON_CARDS} />,
})

/**
 * True once `active` has lasted `delay` ms, and then for at least `min` ms, so
 * a quick change never flashes a placeholder and a slow one never blinks it.
 */
function useSlow(active: boolean, delay = 400, min = 350) {
  const [slow, setSlow] = useState(false)
  const since = useRef(0)
  useEffect(() => {
    if (active) {
      const id = setTimeout(() => {
        since.current = performance.now()
        setSlow(true)
      }, delay)
      return () => clearTimeout(id)
    }
    const id = setTimeout(
      () => setSlow(false),
      Math.max(0, min - (performance.now() - since.current)),
    )
    return () => clearTimeout(id)
  }, [active, delay, min])
  return slow
}

/**
 * The study list: filters over a course's metadata, and a page at a time. All
 * live in the URL (`?type=thematic&page=2`); the server works the list out
 * from it and sends one page, so the browser never holds the whole catalogue.
 * Here the controls change the URL, and the list dims while the next page
 * comes. The filters, the count and the list or grid switch share one bar
 * above the courses, where laravel.com/blog keeps its tabs.
 */
export function StudyList({ result }: { result: StudyPage }) {
  const t = useTranslations('Study.filters')
  const locale = useLocale()
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const [pending, startTransition] = useTransition()
  const query = useMemo(() => readCourseQuery(new URLSearchParams(params.toString())), [params])

  const view = readStudyView(params)
  // The view is the same page of rows drawn another way, so it changes the URL
  // alone: no request, no data fetch, and Next keeps `useSearchParams` in step.
  const setView = (next: StudyView) => {
    if (next === view) return
    const search = new URLSearchParams(params.toString())
    if (next === 'grid') search.set(STUDY_VIEW_PARAM, next)
    else search.delete(STUDY_VIEW_PARAM)
    const qs = search.toString()
    window.history.replaceState(null, '', qs ? `${pathname}?${qs}` : pathname)
  }

  const navigate = (change: (next: URLSearchParams) => void, keepPage = false) => {
    const next = new URLSearchParams(params.toString())
    if (!keepPage) next.delete('page')
    change(next)
    const search = next.toString()
    startTransition(() =>
      router.replace(search ? `${pathname}?${search}` : pathname, { scroll: false }),
    )
  }

  const { options } = result
  const fields: FilterField[] = COURSE_FACETS.filter((f) => options[f].length > 1).map((f) => ({
    id: f,
    label: t(`facets.${f}`),
    options: options[f].map((o) => ({
      value: o.value,
      label: o.label,
      hint: localDigits(o.count, locale),
    })),
  }))

  const chips: FilterChip[] = COURSE_FACETS.flatMap((f) => {
    const value = query[f]
    if (!value) return []
    // Several values of one filter read as a choice: "Short course or Workshop".
    const label = new Intl.ListFormat(locale, { type: 'disjunction' }).format(
      chosenValues(value).map((v) => options[f].find((o) => o.value === v)?.label ?? v),
    )
    return [{ id: f, label: t(`facets.${f}`), value: label }]
  })

  const listRef = useRef<HTMLDivElement>(null)
  const goToPage = (next: number) => {
    navigate((p) => (next > 1 ? p.set('page', String(next)) : p.delete('page')), true)
    listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const pageHref = (page: number) => {
    const next = new URLSearchParams(params.toString())
    if (page > 1) next.set('page', String(page))
    else next.delete('page')
    return `${pathname}${next.size ? `?${next}` : ''}`
  }
  const slow = useSlow(pending)

  return (
    <section className="flex flex-col">
      <div className="pub-study-bar border-y border-pub-rule">
        <div className="pub-study-filters">
          <FilterToolbar
            addFilter={{
              fields,
              label: t('add'),
              onAdd: (chip, field) => {
                const value = field.options
                  .map((o) => (typeof o === 'string' ? { value: o, label: o } : o))
                  .find((o) => (o.label ?? o.value) === chip.value)?.value
                if (value) navigate((next) => next.set(field.id as CourseFacet, value))
              },
            }}
            filters={chips}
            label={t('label')}
            text={{
              empty: t('none'),
              clearAll: t('clearAll'),
              back: t('back'),
              remove: (chip) => t('remove', { chip }),
              added: (chip) => t('added', { chip }),
              removed: (chip) => t('removed', { chip }),
              changed: (field, value) => t('changed', { field, value }),
              cleared: t('cleared'),
            }}
            onClearAll={() => navigate((next) => COURSE_FACETS.forEach((f) => next.delete(f)))}
            onRemove={(id) => navigate((next) => next.delete(id))}
          />
        </div>
        <div className="pub-study-bar-end">
          <p
            aria-live="polite"
            className="font-mono text-(length:--pub-text-xs)/5 whitespace-nowrap text-pub-muted tabular-nums"
          >
            {pending ? t('searching') : t('count', { count: result.total })}
          </p>
          <StudyViewToggle onChange={setView} view={view} />
        </div>
      </div>

      <div
        aria-busy={pending || undefined}
        className="scroll-mt-28 transition-opacity duration-150"
        ref={listRef}
        style={{ opacity: pending && !slow ? 0.55 : 1 }}
      >
        {slow && view === 'grid' ? (
          <StudyGridSkeleton count={Math.max(result.rows.length, GRID_SKELETON_CARDS)} />
        ) : slow ? (
          // The "Searching…" line above speaks for the wait; these are only seen.
          <ul aria-hidden className="pub-reveal-rows" role="list">
            {Array.from({ length: Math.max(result.rows.length, 6) }, (_, i) => (
              <li className="pub-reveal-row pub-writing-row-item pub-study-row-skeleton" key={i}>
                <Skeleton lines={2} />
              </li>
            ))}
          </ul>
        ) : result.rows.length ? (
          <>
            {view === 'grid' ? <StudyGrid rows={result.rows} /> : <CourseRows rows={result.rows} />}
            {result.pageCount > 1 ? (
              // Pages run left to right in either language, like the calendar's arrows.
              <div className="pub-study-pagination border-t border-pub-rule" dir="ltr">
                <Pagination
                  getPageHref={pageHref}
                  formatNumber={(n) => localDigits(n, locale)}
                  label={t('pages')}
                  nextLabel={t('nextPage')}
                  onPageChange={goToPage}
                  page={result.page}
                  pageCount={result.pageCount}
                  pageLabel={(n) => t('page', { n })}
                  previousLabel={t('previousPage')}
                />
              </div>
            ) : null}
          </>
        ) : (
          <div className="px-(--pub-content-padding) py-16 lg:px-(--pub-gutter)">
            <EmptyState description={t('emptyText')} title={t('empty')} />
          </div>
        )}
      </div>
    </section>
  )
}
