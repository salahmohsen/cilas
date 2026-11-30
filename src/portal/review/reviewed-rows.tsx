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

const stringsOf = (value: unknown, yesNo: (answer: boolean) => string): string[] => {
  if (typeof value === 'string') return value.trim() ? [value.trim()] : []
  if (typeof value === 'number') return [String(value)]
  if (typeof value === 'boolean') return [yesNo(value)]
  if (Array.isArray(value)) return value.flatMap((item) => stringsOf(item, yesNo))
  if (typeof value !== 'object' || value === null) return []
  const object = value as Record<string, unknown>
  if ('root' in object)
    return [plainText({ data: object as { root: unknown } }).trim()].filter(Boolean)
  const name = NAME_KEYS.map((key) => object[key]).find(
    (found): found is string => typeof found === 'string' && found.trim() !== '',
  )
  if (name) return [name.trim()]
  return Object.entries(object)
    .filter(([key]) => !BOOKKEEPING.has(key))
    .flatMap(([, item]) => stringsOf(item, yesNo))
}

/** One applicant question: what is asked, the kind of answer, and whether it is required. */
const questionText = (block: unknown, required: string): string => {
  if (typeof block !== 'object' || block === null) return ''
  const { label, name, blockType, required: must } = block as Record<string, unknown>
  const asked = [label, name].find(
    (part): part is string => typeof part === 'string' && part !== '',
  )
  if (!asked) return ''
  return [asked, typeof blockType === 'string' ? blockType : '', must === true ? required : '']
    .filter(Boolean)
    .join(' · ')
}

/** A reviewed field as text: its parts joined, or '' when there is nothing to show. */
export const valueText = (
  field: string,
  value: unknown,
  words: { yesNo: (answer: boolean) => string; required: string },
): string => {
  const { yesNo, required } = words
  if (field === 'applicant_questions' && Array.isArray(value))
    return value
      .map((block) => questionText(block, required))
      .filter(Boolean)
      .join('; ')
  const parts =
    field === 'meta' && typeof value === 'object' && value !== null
      ? ['title', 'description', 'image'].flatMap((key) =>
          stringsOf((value as Record<string, unknown>)[key], yesNo),
        )
      : stringsOf(value, yesNo)
  return parts.join(', ')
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
  const words = { yesNo: (answer: boolean) => t(answer ? 'yes' : 'no'), required: t('required') }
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
