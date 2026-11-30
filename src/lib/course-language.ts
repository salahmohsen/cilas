import { isRelation as isObject } from '@/lib/relation'
import type { Course, Person } from '@/payload-types'

/** Every text in a rich-text tree, joined. */
export const textOf = (node: unknown): string => {
  if (!isObject<{ text?: unknown; children?: unknown[]; root?: unknown }>(node)) return ''
  if (node.root) return textOf(node.root)
  return [
    typeof node.text === 'string' ? node.text : '',
    ...(node.children ?? []).map(textOf),
  ].join(' ')
}

/** Every text in a rich-text tree as one line. */
export const lineOf = (node: unknown): string => textOf(node).replace(/\s+/g, ' ').trim()

/** The direction a text reads in: more Arabic letters than Latin ones reads right to left. */
export const directionOf = (text: string): 'rtl' | 'ltr' => {
  const arabic = (text.match(/[؀-ۿ]/g) ?? []).length
  const latin = (text.match(/[A-Za-z]/g) ?? []).length
  return arabic >= latin ? 'rtl' : 'ltr'
}

/**
 * The language a course's own text is written in, from its title, subtitle
 * and description as read: it may be the other language than the page's.
 */
export const courseLanguage = (course: {
  title: string
  subtitle?: string | null
  description?: unknown
}): 'ar' | 'en' =>
  directionOf(`${course.title} ${course.subtitle ?? ''} ${textOf(course.description)}`) === 'rtl'
    ? 'ar'
    : 'en'

/** The direction and `lang` of a course's own text. */
export const languageOf = (course: Parameters<typeof courseLanguage>[0]) => {
  const lang = courseLanguage(course)
  return { lang, dir: lang === 'ar' ? ('rtl' as const) : ('ltr' as const) }
}

/** The fellows of a course that were read as people, not as ids. */
export const fellowsOf = (course: Pick<Course, 'fellows'>) =>
  (course.fellows ?? []).filter(isObject<Person>)
