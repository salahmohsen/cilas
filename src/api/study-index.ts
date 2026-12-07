import { type Locale } from '@/i18n/routing'
import config from '@payload-config'
import { createTranslator } from 'next-intl'
import { unstable_cache } from 'next/cache'
import pMemoize from 'p-memoize'
import { getPayload } from 'payload'

import type { SiteTier } from '@/access'
import { getStudyCourses } from '@/api/courses.api'
import {
  facetOptions,
  filterCourses,
  type CourseQuery,
  type FacetValue,
  type StudyCard,
} from '@/lib/course-search'
import { PUBLIC_LISTS_TAG } from '@/lib/paths'
import ar from '../../messages/ar.json'
import en from '../../messages/en.json'

const loadStudyIndex = pMemoize(
  async (locale: Locale, tiers: SiteTier[]) => {
    const payload = await getPayload({ config })
    const t = createTranslator({
      locale,
      messages: locale === 'ar' ? ar : en,
      namespace: 'Study.filters',
    })
    return getStudyCourses(payload, locale, (key) => t(key as never), tiers)
  },
  { cache: false, cacheKey: ([locale, tiers]) => `${locale}:${tiers.join(',')}` },
)

// Each render must register the tag and revalidation interval. Share only the
// in-flight query, keyed by locale and access tiers, on concurrent cache misses.
export const getStudyIndex = unstable_cache(
  (locale: Locale, tiers: SiteTier[]) => loadStudyIndex(locale, tiers),
  ['study-index-v7'],
  { tags: [PUBLIC_LISTS_TAG], revalidate: 300 },
)

/** Courses on a page of the study list. */
export const STUDY_PAGE_SIZE = 20

/** What the page sends for one course: enough to show its row. */
export type StudyRow = Pick<
  StudyCard,
  | 'id'
  | 'href'
  | 'title'
  | 'description'
  | 'image'
  | 'imageAlt'
  | 'imageFocalPoint'
  | 'imageWidth'
  | 'imageHeight'
> & {
  /** Its course type, cycle (season and year) and place, each with its label. */
  type: FacetValue
  season?: FacetValue
  year?: string
  place?: string
  /** Whether registration is open or closed, when the course takes it. */
  registration?: FacetValue
  /** Who teaches it. */
  fellows: FacetValue[]
}

/** A course of the index as its row: the card's own fields, and the first value of each facet the row prints. */
const toStudyRow = ({
  id,
  href,
  title,
  description,
  image,
  imageAlt,
  imageFocalPoint,
  imageWidth,
  imageHeight,
  facets,
}: StudyCard): StudyRow => ({
  id,
  href,
  title,
  description,
  image,
  imageAlt,
  imageFocalPoint,
  imageWidth,
  imageHeight,
  type: facets.type?.[0] ?? { value: '', label: '' },
  ...(facets.season?.[0] ? { season: facets.season[0] } : {}),
  ...(facets.year?.[0] ? { year: facets.year[0].label } : {}),
  ...(facets.place?.[0] ? { place: facets.place[0].label } : {}),
  ...(facets.registration?.[0] ? { registration: facets.registration[0] } : {}),
  fellows: facets.fellow ?? [],
})

/** The public courses one fellow taught, as the study list's rows, newest first. */
export const getFellowStudyRows = async (locale: Locale, fellowSlug: string): Promise<StudyRow[]> =>
  (await getStudyIndex(locale, ['public']))
    .filter((course) => course.facets.fellow?.some((f) => f.value === fellowSlug))
    .map(toStudyRow)

export type StudyPage = {
  rows: StudyRow[]
  /** How many courses match, across all pages. */
  total: number
  page: number
  pageCount: number
  /** Each filter's values across all courses, with how many each has. */
  options: ReturnType<typeof facetOptions>
}

/**
 * One page of the study list, worked out on the server: the courses that
 * match the filters and search, newest first, cut to the page asked for.
 * Only that page's rows (and the filters' options) go to the browser.
 */
export const getStudyPage = async (
  locale: Locale,
  query: CourseQuery,
  page: number,
): Promise<StudyPage> => {
  const index = await getStudyIndex(locale, ['public'])
  const matches = filterCourses(index, query)
  const pageCount = Math.max(1, Math.ceil(matches.length / STUDY_PAGE_SIZE))
  const current = Math.min(Math.max(1, Math.floor(page) || 1), pageCount)
  return {
    rows: matches.slice((current - 1) * STUDY_PAGE_SIZE, current * STUDY_PAGE_SIZE).map(toStudyRow),
    total: matches.length,
    page: current,
    pageCount,
    options: facetOptions(index),
  }
}
