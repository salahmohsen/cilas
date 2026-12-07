import { latinDigits, localDigits } from '@/lib/digits'
import type { FocalPoint } from '@/lib/media-image'

export const COURSE_FACETS = [
  'registration',
  'type',
  'season',
  'year',
  'academic',
  'place',
  'fellow',
  'format',
  'language',
] as const
export type CourseFacet = (typeof COURSE_FACETS)[number]

/** `rank` orders values with a natural order (seasons, course types). */
export type FacetValue = { value: string; label: string; rank?: number }

/** A course's term: its season and year, the year alone, or a dash. */
export const courseTerm = (row: { season?: FacetValue; year?: string }, locale: string) =>
  localDigits(
    row.season && row.year ? `${row.season.label} ${row.year}` : (row.year ?? '—'),
    locale,
  )

export type StudyCourse = {
  id: number
  href: string
  title: string
  sublabel?: string
  description?: string
  image?: string
  imageAlt?: string
  imageFocalPoint?: FocalPoint
  /** The cover's own size, so a card can hold its shape before it loads. */
  imageWidth?: number
  imageHeight?: number
  /** Sorts the list: newest first. */
  startDate: string
  /** The last day to register (YYYY-MM-DD), its own or its cycle's. */
  deadline?: string
  facets: Partial<Record<CourseFacet, FacetValue[]>>
  /** Unique normalised words, space separated. */
  words: string
}

/** A course as the page gets it: its words stay on the server (they are most of its size). */
export type StudyCard = Omit<StudyCourse, 'words'>

/**
 * Folds the differences a reader does not type: case, Latin accents, Arabic
 * diacritics and tatweel, and the alef, ya and ta marbuta variants.
 */
export const normaliseSearch = (text: string): string =>
  latinDigits(text)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\u064b-\u065f\u0670ـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')

const splitWords = (text: string): string[] =>
  normaliseSearch(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)

export const searchWords = (texts: Array<string | null | undefined>): string =>
  [...new Set(texts.flatMap((t) => (t ? splitWords(t) : [])))].join(' ')

export const matchesQuery = (words: string, query: string): boolean => {
  const wanted = splitWords(query)
  if (!wanted.length) return true
  const haystack = ` ${words} `
  return wanted.every((w) => haystack.includes(w))
}

export type CourseQuery = { q?: string } & Partial<Record<CourseFacet, string>>

/** Reads the query and filters from URL parameters, ignoring anything else. */
export const readCourseQuery = (params: URLSearchParams): CourseQuery => {
  const query: CourseQuery = {}
  const q = params.get('q')?.trim()
  if (q) query.q = q
  for (const facet of COURSE_FACETS) {
    const value = params.get(facet)
    if (value) query[facet] = value.toLowerCase()
  }
  return query
}

/** A filter's chosen values: one, or several joined by commas (`type=short,workshop`). */
export const chosenValues = (value: string): string[] => value.split(',').filter(Boolean)

/**
 * The type filters with a heading of their own on the study page: each type,
 * and the home page's paired Short courses and Workshops card.
 */
const STUDY_HEADINGS = new Map([
  ['core', 'core'],
  ['thematic', 'thematic'],
  ['lab', 'lab'],
  ['workshop', 'workshop'],
  ['short', 'short'],
  ['short,workshop', 'shortWorkshop'],
] as const)
export type StudyHeading = typeof STUDY_HEADINGS extends Map<string, infer H> ? H : never

/** The heading the chosen types earn, in any order; none for no type or another mix. */
export const studyHeading = (type: string | undefined): StudyHeading | undefined =>
  type ? STUDY_HEADINGS.get(chosenValues(type).toSorted().join(',') as 'core') : undefined

/** True when the course has one of the chosen values of every filter. */
const matchesFacets = (course: Pick<StudyCourse, 'facets'>, query: CourseQuery): boolean =>
  COURSE_FACETS.every((f) => {
    const chosen = query[f]
    if (!chosen) return true
    const wanted = chosenValues(chosen)
    return (course.facets[f] ?? []).some((v) => wanted.includes(v.value))
  })

/** The courses that match every chosen filter and the search words. */
export const filterCourses = (courses: StudyCourse[], query: CourseQuery): StudyCourse[] =>
  courses.filter((c) => matchesFacets(c, query) && matchesQuery(c.words, query.q ?? ''))

/**
 * Each facet's values across the courses, with how many courses have each:
 * the options the filter menu offers. Years sort newest first, ranked values
 * by rank, the rest by label.
 */
export const facetOptions = (
  courses: StudyCard[],
): Record<CourseFacet, Array<FacetValue & { count: number }>> => {
  const out = {} as Record<CourseFacet, Array<FacetValue & { count: number }>>
  for (const facet of COURSE_FACETS) {
    const seen = new Map<string, FacetValue & { count: number }>()
    for (const c of courses)
      for (const v of c.facets[facet] ?? []) {
        const known = seen.get(v.value)
        if (known) known.count++
        else seen.set(v.value, { ...v, count: 1 })
      }
    const values = [...seen.values()]
    out[facet] =
      facet === 'year' || facet === 'academic'
        ? values.sort((a, b) => b.value.localeCompare(a.value))
        : values.sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0) || a.label.localeCompare(b.label))
  }
  return out
}
