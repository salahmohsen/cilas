import { routing, type Locale } from '@/i18n/routing'
import { plainText } from '@/lib/plaintext'

/** The fields the gate reads, as a read with `locale: 'all'` returns them. */
export type CourseAllLocales = {
  title?: Partial<Record<Locale, string | null>> | null
  /** Lexical JSON per language. */
  description?: Partial<Record<Locale, unknown>> | null
  course_type?: string | null
}

/** `field` is the course field that holds the gap; `syllabus` lists the sessions. */
export type SubmitGap = {
  field: 'title' | 'description' | 'course_type' | 'syllabus'
  label: string
  message: string
}

const GAPS = {
  title: { field: 'title', label: 'Title', message: 'Add a title.' },
  description: {
    field: 'description',
    label: 'Description',
    message: 'Add a description in the language of the title.',
  },
  course_type: { field: 'course_type', label: 'Course Type', message: 'Choose a course type.' },
  syllabus: { field: 'syllabus', label: 'Sessions', message: 'Add at least one session.' },
} as const satisfies { [F in SubmitGap['field']]: SubmitGap & { field: F } }

/** Whether a field path is one the gate refuses. */
export const isSubmitGapField = (path: string): path is SubmitGap['field'] =>
  Object.hasOwn(GAPS, path)

const written = (value: string | null | undefined) => Boolean(value?.trim())

const describes = (value: unknown) =>
  typeof value === 'object' &&
  value !== null &&
  'root' in value &&
  written(plainText({ data: value as { root: unknown } }))

/**
 * What a course still needs before its fellow may submit it (D4): a title and a
 * description in one language, a course type, and a session. The gaps come in
 * the order of the course form.
 */
export const courseSubmitGaps = (course: CourseAllLocales, sessionCount: number): SubmitGap[] => {
  const titled = routing.locales.filter((locale) => written(course.title?.[locale]))
  const complete = titled.some((locale) => describes(course.description?.[locale]))
  return [
    ...(titled.length === 0 ? [GAPS.title] : []),
    ...(complete ? [] : [GAPS.description]),
    ...(course.course_type ? [] : [GAPS.course_type]),
    ...(sessionCount < 1 ? [GAPS.syllabus] : []),
  ]
}
