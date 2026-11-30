import { flattenTopLevelFields, type Field } from 'payload'
import { describe, expect, it } from 'vitest'

import { Articles } from '@/collections/Articles'
import { Courses } from '@/collections/Courses'
import { Publications } from '@/collections/Publications'
import { CREDIT_ROLES } from '@/fields/credits'
import { LANGUAGE_OPTIONS } from '@/fields/language'
import { courseQuestionBlocks } from '@/forms/form-fields'
import { REVIEWED_FIELDS, type ReviewedCollection } from '@/lib/reviewed-fields'

import { messagesOf } from '../../../testing/intl.test-utils'
import { OPTION_FIELDS } from './reviewed-rows'

const COLLECTIONS = { articles: Articles, courses: Courses, publications: Publications } as const

const selectsOf = (collection: ReviewedCollection) =>
  flattenTopLevelFields(COLLECTIONS[collection].fields as Field[]).flatMap((field) =>
    'name' in field && field.type === 'select' && REVIEWED_FIELDS[collection].includes(field.name!)
      ? [field]
      : [],
  )

const labelsIn = (locale: 'en' | 'ar', field: string) =>
  (messagesOf[locale].Portal.document.option as Record<string, Record<string, string>>)[field] ?? {}

describe('select labels in the Details rows, from the field config', () => {
  const selects = (Object.keys(COLLECTIONS) as ReviewedCollection[]).flatMap(selectsOf)

  it('every reviewed select field is one ReviewedRows maps, and the reverse', () => {
    expect(new Set(selects.map((field) => field.name))).toEqual(OPTION_FIELDS)
  })

  for (const locale of ['en', 'ar'] as const)
    it(`${locale}: every option of every reviewed select has a label`, () => {
      for (const field of selects)
        for (const option of field.options) {
          const value = typeof option === 'string' ? option : option.value
          expect(labelsIn(locale, field.name), `${field.name}.${value}`).toHaveProperty(value)
        }
    })

  for (const locale of ['en', 'ar'] as const)
    it(`${locale}: every applicant question kind has a label`, () => {
      for (const block of courseQuestionBlocks())
        expect(labelsIn(locale, 'blockType'), block.slug).toHaveProperty(block.slug)
    })

  for (const locale of ['en', 'ar'] as const)
    it(`${locale}: every credit role and original language has a label`, () => {
      for (const role of CREDIT_ROLES) expect(labelsIn(locale, 'role'), role).toHaveProperty(role)
      for (const { value } of LANGUAGE_OPTIONS)
        expect(labelsIn(locale, 'original_language'), value).toHaveProperty(value)
    })
})
