import { localeOf } from '@/i18n/routing'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { Suspense } from 'react'

import { getStudyPage } from '@/api/study-index'
import { readCourseQuery, studyHeading, type CourseQuery } from '@/lib/course-search'
import { Schema } from '@/components/schema'
import { StudyList } from '@/components/study-list'
import { itemListSchema, absoluteUrl } from '@/lib/schema'
import { pageAlternates } from '@/lib/seo'

type Props = {
  params: Promise<{ locale: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

const readQuery = (raw: Record<string, string | string[] | undefined>) =>
  readCourseQuery(
    new URLSearchParams(
      Object.entries(raw).flatMap(([key, value]) =>
        typeof value === 'string' ? [[key, value]] : [],
      ),
    ),
  )

/** The page's title and lead: a chosen type's own, else the archive's. */
const headingCopy = async (query: CourseQuery) => {
  const t = await getTranslations('Study')
  const heading = studyHeading(query.type)
  return heading
    ? {
        heading,
        title: t(`headings.${heading}.title`),
        lead: t(`headings.${heading}.description`),
      }
    : { heading, title: t('title'), lead: t('heroQuote') }
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const [{ locale }, raw] = await Promise.all([params, searchParams])
  const query = readQuery(raw)
  const [result, { title, lead }] = await Promise.all([
    getStudyPage(localeOf(locale), query, Number(raw.page) || 1),
    headingCopy(query),
  ])
  const canonicalQuery = new URLSearchParams(query)
  if (result.page > 1) canonicalQuery.set('page', String(result.page))
  return {
    title: `${title} · CILAS`,
    description: lead,
    alternates: pageAlternates(`/study${canonicalQuery.size ? `?${canonicalQuery}` : ''}`, locale),
    ...(Object.keys(query).length ? { robots: { index: false } } : {}),
  }
}

/**
 * The course archive, laid out as laravel.com/blog: the title and lead in a
 * band, the filters and the list or grid switch in the tabs bar's place, then
 * the courses edge to edge between the rails.
 */
export default async function CoursesPage({ params, searchParams }: Props) {
  const [{ locale }, raw] = await Promise.all([params, searchParams])
  const query = readQuery(raw)
  const [t, result, { heading, title, lead }] = await Promise.all([
    getTranslations('Study'),
    // The search, filters and page are worked out here: the browser gets one page.
    getStudyPage(localeOf(locale), query, Number(raw.page) || 1),
    headingCopy(query),
  ])

  // What a search engine reads: the courses this page of the list shows, in
  // its order, each entry pointing at its course page (the paired summary
  // page Google's course-list carousel asks for).
  const list = itemListSchema(result.rows.map((row) => absoluteUrl(row.href)))

  // The whole catalogue, for the archive's own header: every course, and the first year.
  const all = result.options.type.reduce((n, o) => n + o.count, 0)
  const firstYear = result.options.year.at(-1)?.value

  return (
    <>
      {list ? <Schema data={list} /> : null}
      <header className="px-(--pub-content-padding) pt-12 pb-8 sm:pt-16 lg:px-(--pub-gutter) lg:pt-24 lg:pb-10">
        <h1 className="pub-study-title">{title}</h1>
        <p className="pub-study-lead mt-5 text-pub-secondary">{lead}</p>
        {heading ? null : (
          <p className="mt-2 text-(length:--pub-text-sm)/5 text-pub-secondary">
            {t('heroAttribution').replace(/^\s*[—–-]\s*/, '')}
          </p>
        )}
        <p className="mt-6 font-mono text-(length:--pub-text-xs)/5 text-pub-muted tabular-nums">
          {heading || !firstYear
            ? t('filters.count', { count: result.total })
            : t('since', { count: all, year: firstYear })}
        </p>
      </header>
      <Suspense>
        <StudyList result={result} />
      </Suspense>
    </>
  )
}
