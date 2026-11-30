import { useTranslations } from 'next-intl'

import { plainText } from '@/lib/plaintext'
import { REVIEWED_FIELDS, type ReviewedCollection } from '@/lib/reviewed-fields'
import { textDirection } from '@/lib/text-direction'

import styles from './review.module.css'

/**
 * The reviewed fields each body draws itself. Everything else in
 * `REVIEWED_FIELDS` (but the title, which the page header draws) shows here as
 * a label and a value, so a reviewer sees every field on a first submission,
 * when there is no diff. A unit test fails when a field is drawn by nothing.
 */
export const BODY_DRAWS: Record<ReviewedCollection, readonly string[]> = {
  articles: ['body'],
  courses: [
    'epigraph',
    'description',
    'fellows',
    'bibliography',
    'facilitator_note',
    'content_warning',
  ],
  publications: [],
}

/** The fields `ReviewedRows` lists, in `REVIEWED_FIELDS` order. */
export const SHOWN_AS_ROWS: Record<ReviewedCollection, readonly string[]> = {
  articles: [],
  courses: [],
  publications: [],
}
for (const collection of Object.keys(SHOWN_AS_ROWS) as ReviewedCollection[]) {
  SHOWN_AS_ROWS[collection] = REVIEWED_FIELDS[collection].filter(
    (field) => field !== 'title' && !BODY_DRAWS[collection].includes(field),
  )
}

/** Keys that hold file or row bookkeeping, never something a reviewer reads. */
const BOOKKEEPING = new Set([
  'id',
  'blockType',
  'blockName',
  'createdAt',
  'updatedAt',
  'url',
  'mimeType',
  'filesize',
  'width',
  'height',
  'focalX',
  'focalY',
  'thumbnailURL',
  'sizes',
])

/** A document, person, tag or file says what it is with the first of these. */
const NAME_KEYS = ['title', 'name', 'alt', 'filename'] as const

/** What a reader can see of a value: names, and how many relations they may not read. */
type Found = { names: string[]; hidden: number }

/**
 * A relation the reader may not read arrives as its bare id, a number. The id
 * is never shown: it counts as one hidden item. No reviewed field holds a
 * number of its own, and the file and row numbers are bookkeeping.
 */
const collect = (value: unknown, yesNo: (answer: boolean) => string, found: Found): void => {
  if (typeof value === 'string') {
    if (value.trim()) found.names.push(value.trim())
  } else if (typeof value === 'number') found.hidden += 1
  else if (typeof value === 'boolean') found.names.push(yesNo(value))
  else if (Array.isArray(value)) for (const item of value) collect(item, yesNo, found)
  else if (typeof value === 'object' && value !== null) {
    const object = value as Record<string, unknown>
    if ('root' in object) {
      const text = plainText({ data: object as { root: unknown } }).trim()
      if (text) found.names.push(text)
      return
    }
    const name = NAME_KEYS.map((key) => object[key]).find(
      (n): n is string => typeof n === 'string' && n.trim() !== '',
    )
    if (name) found.names.push(name.trim())
    else
      for (const [key, item] of Object.entries(object))
        if (!BOOKKEEPING.has(key)) collect(item, yesNo, found)
  }
}

/** The select fields among the reviewed ones. A test holds this to the field config. */
export const OPTION_FIELDS: ReadonlySet<string> = new Set([
  'requested_tier',
  'course_type',
  'location',
  'teaching_languages',
  'kind',
  'license',
])

type Words = {
  yesNo: (answer: boolean) => string
  required: string
  /** The translated label of a select value, or the value when it has none. */
  option: (field: string, value: string) => string
  notVisible: (n: number) => string
  moreNotVisible: (names: string, n: number) => string
}

/** One applicant question: what is asked, the kind of answer, and whether it is required. */
const questionText = (block: unknown, words: Words): string => {
  if (typeof block !== 'object' || block === null) return ''
  const { label, name, blockType, required: must } = block as Record<string, unknown>
  const asked = [label, name].find(
    (part): part is string => typeof part === 'string' && part !== '',
  )
  if (!asked) return ''
  return [
    asked,
    typeof blockType === 'string' ? words.option('blockType', blockType) : '',
    must === true ? words.required : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

/** A reviewed field as text: its parts joined, or '' when there is nothing to show. */
export const valueText = (field: string, value: unknown, words: Words): string => {
  if (field === 'applicant_questions' && Array.isArray(value))
    return value
      .map((block) => questionText(block, words))
      .filter(Boolean)
      .join('; ')
  if (OPTION_FIELDS.has(field))
    return [value]
      .flat()
      .filter((item): item is string => typeof item === 'string' && item !== '')
      .map((item) => words.option(field, item))
      .join(', ')
  const found: Found = { names: [], hidden: 0 }
  if (field === 'meta' && typeof value === 'object' && value !== null)
    for (const key of ['title', 'description', 'image'])
      collect((value as Record<string, unknown>)[key], words.yesNo, found)
  else collect(value, words.yesNo, found)
  const names = found.names.join(', ')
  if (found.hidden === 0) return names
  return names ? words.moreNotVisible(names, found.hidden) : words.notVisible(found.hidden)
}

/**
 * The reviewed fields no body draws, as label and value rows. A value is text:
 * a media file by its alt or file name, a relation by its title or name, a
 * list by its items. An empty value is left out, and with no rows there is no
 * list.
 */
export function ReviewedRows({
  collection,
  doc,
}: {
  collection: ReviewedCollection
  doc: object
}): React.JSX.Element | null {
  const t = useTranslations('Portal.document')
  const words: Words = {
    yesNo: (answer) => t(answer ? 'yes' : 'no'),
    required: t('required'),
    option: (field, value) => {
      const key = `option.${field}.${value}` as 'option.kind.other'
      return t.has(key) ? t(key) : value
    },
    notVisible: (n) => t('notVisible', { n }),
    moreNotVisible: (names, n) => t('moreNotVisible', { names, n }),
  }
  const rows = SHOWN_AS_ROWS[collection]
    .map((field) => ({
      field,
      text: valueText(field, (doc as Record<string, unknown>)[field], words),
    }))
    .filter(({ text }) => text !== '')
  if (rows.length === 0) return null
  return (
    <section aria-labelledby="reviewed-rows-title" className={styles.rows}>
      <h2 id="reviewed-rows-title" className={styles.rowsTitle}>
        {t('details')}
      </h2>
      <dl className={styles.list}>
        {rows.map(({ field, text }) => {
          const dir = textDirection(text)
          return (
            <div key={field} className={styles.item} data-field={field}>
              <dt className={styles.term}>{t(`field.${field}` as 'field.meta')}</dt>
              <dd className={styles.value} dir={dir} lang={dir === 'rtl' ? 'ar' : 'en'}>
                {text}
              </dd>
            </div>
          )
        })}
      </dl>
    </section>
  )
}
