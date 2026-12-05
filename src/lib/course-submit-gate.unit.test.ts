import { describe, expect, it } from 'vitest'

import { courseSubmitGaps, type CourseAllLocales } from '@/lib/course-submit-gate'

const text = (value: string) => ({ type: 'text', text: value })
const paragraph = (...children: unknown[]) => ({ type: 'paragraph', children })
const lexical = (...children: unknown[]) => ({ root: { type: 'root', children } })
const said = lexical(paragraph(text('What we read.')))

const fieldsOf = (course: CourseAllLocales, sessions = 1) =>
  courseSubmitGaps(course, sessions).map((gap) => gap.field)

describe('courseSubmitGaps', () => {
  it('passes a course with title and description in Arabic, a type and a session', () => {
    expect(
      fieldsOf({ title: { ar: 'عنوان' }, description: { ar: said }, course_type: 'THEMATIC' }),
    ).toEqual([])
  })

  it('passes a course with title and description in English, a type and a session', () => {
    expect(
      fieldsOf({ title: { en: 'Title' }, description: { en: said }, course_type: 'THEMATIC' }),
    ).toEqual([])
  })

  it('asks for a description in the language of the title', () => {
    expect(
      fieldsOf({ title: { en: 'Title' }, description: { ar: said }, course_type: 'THEMATIC' }),
    ).toEqual(['description'])
  })

  it('asks for a title and a description when no language has a title', () => {
    expect(fieldsOf({ description: { en: said }, course_type: 'THEMATIC' })).toEqual([
      'title',
      'description',
    ])
  })

  it('counts a description of empty paragraphs as missing, and a list with text as written', () => {
    const empty = lexical(paragraph(), paragraph(text('  ')))
    expect(
      fieldsOf({ title: { en: 'Title' }, description: { en: empty }, course_type: 'THEMATIC' }),
    ).toEqual(['description'])
    const list = lexical({
      type: 'list',
      children: [{ type: 'listitem', children: [text('A reading')] }],
    })
    expect(
      fieldsOf({ title: { en: 'Title' }, description: { en: list }, course_type: 'THEMATIC' }),
    ).toEqual([])
  })

  it('counts a title of spaces as missing', () => {
    expect(
      fieldsOf({ title: { en: '   ' }, description: { en: said }, course_type: 'THEMATIC' }),
    ).toEqual(['title', 'description'])
  })

  it('asks for a course type', () => {
    expect(fieldsOf({ title: { en: 'Title' }, description: { en: said } })).toEqual(['course_type'])
  })

  it('asks for a session', () => {
    expect(
      fieldsOf({ title: { en: 'Title' }, description: { en: said }, course_type: 'THEMATIC' }, 0),
    ).toEqual(['syllabus'])
  })

  it('lists every gap in the order of the form', () => {
    expect(courseSubmitGaps({}, 0)).toEqual([
      expect.objectContaining({ field: 'title' }),
      expect.objectContaining({ field: 'description' }),
      expect.objectContaining({ field: 'course_type' }),
      expect.objectContaining({ field: 'syllabus' }),
    ])
  })
})
