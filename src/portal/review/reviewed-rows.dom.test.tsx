import { cleanup, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { REVIEWED_FIELDS, type ReviewedCollection } from '@/lib/reviewed-fields'
import type { Article, Course } from '@/payload-types'

import { renderWithIntl } from '../../../testing/intl.test-utils'
import { BODY_DRAWS, ReviewedRows, SHOWN_AS_ROWS } from './reviewed-rows'

afterEach(cleanup)

const FILLED: Record<ReviewedCollection, Record<string, unknown>> = {
  articles: {
    subtitle: 'Sub',
    cover_image: { alt: 'A cover' },
    requested_tier: 'community',
    authors: [{ name: 'Mona' }],
    credits: [{ name: 'Sam' }],
    translation: { original_title: 'Original' },
    tags: [{ title: 'Memory' }],
    related_articles: [{ title: 'Other article' }],
    meta: { title: 'Meta title', description: 'Meta text' },
  },
  courses: {
    subtitle: 'Sub',
    course_type: 'THEMATIC',
    location: 'Cairo',
    teaching_languages: ['en', 'ar'],
    language_note: 'Mixed',
    syllabus_tentative: true,
    applicant_questions: [
      { name: 'motivation', label: 'Why apply?', blockType: 'text', required: true },
    ],
    cover_image: { filename: 'cover.jpg' },
    meta: { title: 'M' },
  },
  publications: {
    cover_image: { alt: 'Cover' },
    subtitle: 'Sub',
    intro: 'Intro',
    kind: 'research',
    articles: [{ title: 'A' }],
    editors: [{ name: 'E' }],
    credits: [{ name: 'C' }],
    produced_by: 'Press',
    license: 'cc',
    print_edition_url: 'https://example.test',
    meta: { title: 'M' },
  },
}

describe('ReviewedRows', () => {
  for (const collection of ['articles', 'courses', 'publications'] as const) {
    it(`${collection}: BODY_DRAWS, title and the rendered keys equal REVIEWED_FIELDS`, () => {
      renderWithIntl(<ReviewedRows collection={collection} doc={FILLED[collection] as never} />)
      const rendered = [...document.querySelectorAll('[data-field]')].map((node) =>
        node.getAttribute('data-field'),
      )
      expect([...BODY_DRAWS[collection], 'title', ...rendered].sort()).toEqual(
        [...REVIEWED_FIELDS[collection]].sort(),
      )
      expect(SHOWN_AS_ROWS[collection]).toEqual(rendered)
      cleanup()
    })
  }

  it('a course shows its subtitle, language note and applicant questions', () => {
    renderWithIntl(<ReviewedRows collection="courses" doc={FILLED.courses as unknown as Course} />)
    expect(screen.getByText('Sub')).toBeInTheDocument()
    expect(screen.getByText('Mixed')).toBeInTheDocument()
    expect(screen.getByText('Why apply? · Short answer · Required')).toBeInTheDocument()
    expect(screen.getByText('Yes')).toBeInTheDocument()
  })

  it("shows a question's choices, help text and limits, so a changed choice shows", () => {
    const question = (second: string) =>
      ({
        applicant_questions: [
          {
            name: 'day',
            label: 'Which day?',
            blockType: 'radio',
            options: [
              { label: 'Friday', value: 'fri' },
              { label: second, value: 'sat' },
            ],
            description: {
              root: {
                type: 'root',
                version: 1,
                children: [
                  {
                    type: 'paragraph',
                    version: 1,
                    children: [{ type: 'text', version: 1, text: 'Pick one.' }],
                  },
                ],
              },
            },
          },
          { name: 'bio', label: 'About you', blockType: 'textarea', minWords: 50 },
        ],
      }) as unknown as Course
    renderWithIntl(<ReviewedRows collection="courses" doc={question('Saturday')} />)
    expect(
      screen.getByText(/Which day\? · One choice · Friday, Saturday · Pick one\./),
    ).toBeInTheDocument()
    expect(screen.getByText(/About you · Long answer · At least 50 words/)).toBeInTheDocument()
    cleanup()
    renderWithIntl(<ReviewedRows collection="courses" doc={question('Sunday')} />)
    expect(screen.getByText(/Friday, Sunday/)).toBeInTheDocument()
  })

  it('writes a media alt, a relation name and the meta title and description', () => {
    renderWithIntl(
      <ReviewedRows collection="articles" doc={FILLED.articles as unknown as Article} />,
    )
    expect(screen.getByText('A cover')).toBeInTheDocument()
    expect(screen.getByText('Mona')).toBeInTheDocument()
    expect(screen.getByText('Meta title, Meta text')).toBeInTheDocument()
  })

  it('an image-only search listing still shows a row', () => {
    renderWithIntl(
      <ReviewedRows
        collection="articles"
        doc={{ meta: { image: { alt: 'Share card' } } } as unknown as Article}
      />,
    )
    expect(screen.getByText('Share card')).toBeInTheDocument()
  })

  it('leaves an empty value out, and renders nothing when every row is empty', () => {
    const { container } = renderWithIntl(
      <ReviewedRows collection="articles" doc={{ tags: [], meta: {}, credits: null } as never} />,
    )
    expect(container.querySelector('dl')).toBeNull()
    expect(container.textContent).toBe('')
  })

  it('never prints a database id: a relation the reader cannot read counts as hidden', () => {
    renderWithIntl(
      <ReviewedRows
        collection="articles"
        doc={
          {
            authors: [{ name: 'Mona' }, 26984],
            related_articles: [27043],
            tags: [11, 12],
          } as unknown as Article
        }
      />,
    )
    const text = document.body.textContent ?? ''
    expect(text).not.toMatch(/\d{3,}/)
    expect(screen.getByText('Mona, and 1 more not visible to you')).toBeInTheDocument()
    expect(screen.getByText('1 item not visible to you')).toBeInTheDocument()
    expect(screen.getByText('2 items not visible to you')).toBeInTheDocument()
  })

  it('writes each select value as its label, in Arabic too', () => {
    const doc = {
      requested_tier: 'community',
      course_type: 'THEMATIC',
      location: ['OFFLINE', 'ONLINE'],
      teaching_languages: ['ar', 'en'],
      applicant_questions: [{ name: 'why', label: 'Why?', blockType: 'textarea' }],
    } as unknown as Course
    renderWithIntl(<ReviewedRows collection="courses" doc={doc} />)
    expect(screen.getByText('Thematic course')).toBeInTheDocument()
    expect(screen.getByText('In person, Online')).toBeInTheDocument()
    expect(screen.getByText('Arabic, English')).toBeInTheDocument()
    expect(screen.getByText('Why? · Long answer')).toBeInTheDocument()
    cleanup()
    renderWithIntl(<ReviewedRows collection="courses" doc={doc} />, { locale: 'ar' })
    expect(screen.getByText('مقرر موضوعي')).toBeInTheDocument()
    expect(screen.getByText('العربية, الإنجليزية')).toBeInTheDocument()
  })

  it('writes a credit role and a translation language as labels, and keeps an unknown one', () => {
    const doc = {
      credits: [
        { role: 'copy_editor', people: [{ name: 'Mona' }] },
        { role: 'not_a_role', people: [{ name: 'Sam' }] },
      ],
      translation: { original_language: 'de' },
    } as unknown as Article
    renderWithIntl(<ReviewedRows collection="articles" doc={doc} />)
    expect(screen.getByText('Copy editor, Mona, not_a_role, Sam')).toBeInTheDocument()
    expect(screen.getByText('German')).toBeInTheDocument()
    cleanup()
    renderWithIntl(<ReviewedRows collection="articles" doc={doc} />, { locale: 'ar' })
    expect(screen.getByText('الألمانية')).toBeInTheDocument()
    expect(screen.getByText('مدقق لغوي, Mona, not_a_role, Sam')).toBeInTheDocument()
  })

  it('a course fellow the reader cannot read counts as hidden, and a readable one is not lost', () => {
    renderWithIntl(
      <ReviewedRows
        collection="courses"
        doc={{ fellows: [{ name: 'Mona' }, 4242] } as unknown as Course}
      />,
    )
    expect(screen.getByText('Mona, and 1 more not visible to you')).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/\d{3,}/)
    cleanup()
    renderWithIntl(
      <ReviewedRows
        collection="courses"
        doc={{ fellows: [{ name: 'Mona' }], subtitle: 'Sub' } as unknown as Course}
      />,
    )
    expect(document.querySelector('[data-field="fellows"]')).toBeNull()
  })

  it("shows an applicant question's image by its alt, its file name, or as hidden", () => {
    const ask = (image: unknown) =>
      ({
        applicant_questions: [{ name: 'q', label: 'Look', blockType: 'textarea', image }],
      }) as unknown as Course
    renderWithIntl(<ReviewedRows collection="courses" doc={ask({ alt: 'A map', id: 7 })} />)
    expect(screen.getByText('Look · Long answer · A map')).toBeInTheDocument()
    cleanup()
    renderWithIntl(<ReviewedRows collection="courses" doc={ask({ filename: 'map.png' })} />)
    expect(screen.getByText('Look · Long answer · map.png')).toBeInTheDocument()
    cleanup()
    renderWithIntl(<ReviewedRows collection="courses" doc={ask(4242)} />)
    expect(screen.getByText('Look · Long answer · 1 item not visible to you')).toBeInTheDocument()
    cleanup()
    renderWithIntl(<ReviewedRows collection="courses" doc={ask(null)} />)
    expect(screen.getByText('Look · Long answer')).toBeInTheDocument()
  })
})
