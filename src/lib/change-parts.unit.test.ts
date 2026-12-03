import { describe, expect, it } from 'vitest'

import { changePartsOf, entryChanges, type PartLookup } from './change-parts'
import type { ReviewedDoc } from './review-status'

const lexical = (...paragraphs: string[]) => ({
  root: {
    type: 'root',
    children: paragraphs.map((text) => ({ type: 'paragraph', children: [{ type: 'text', text }] })),
  },
})

const doc = (fields: Record<string, unknown>) =>
  ({ id: 1, updatedAt: '2036-01-01T00:00:00.000Z', ...fields }) satisfies ReviewedDoc

const lookup: PartLookup = {
  names: new Map([
    ['people:1', 'Ann'],
    ['people:2', 'Bo'],
    ['articles:7', 'Seven'],
    ['articles:8', 'Eight'],
  ]),
  covers: new Map([
    [42, { src: '/media/red.jpg', alt: 'A red door' }],
    [57, { src: '/media/blue.jpg', alt: 'A blue door' }],
  ]),
}

describe('changePartsOf: the one field-to-part table', () => {
  it('a first send is one submission part with its first lines, language and word count', () => {
    expect(
      changePartsOf(
        'articles',
        null,
        doc({ body: { ar: lexical('مرحبا بكم', 'فقرة ثانية') }, requested_tier: 'public' }),
        lookup,
      ),
    ).toEqual([
      {
        op: 'submission',
        excerpt: 'مرحبا بكم\nفقرة ثانية',
        lang: 'ar',
        words: 4,
        requestedTier: 'public',
      },
    ])
  })

  it('a title in one locale is a title part in that language', () => {
    const base = doc({ title: { en: 'Same', ar: 'قديم' } })
    const next = doc({ title: { en: 'Same', ar: 'جديد' } })
    expect(changePartsOf('articles', base, next, lookup)).toEqual([
      { op: 'title', lang: 'ar', from: 'قديم', to: 'جديد' },
    ])
  })

  it('rich text gives one part per paragraph at its place: marked words, a new one, a removed one', () => {
    const base = doc({ body: lexical('One', 'A translator rarely works alone', 'Three', 'Gone') })
    const next = doc({
      body: lexical('One', 'A translator never works alone', 'Three', 'Four', 'Five'),
    })
    const parts = changePartsOf('articles', base, next, lookup)
    expect(
      parts.map((part) => (part.op === 'text' ? [part.paragraph, part.added ?? false] : null)),
    ).toEqual([
      [2, false],
      [4, false],
      [5, true],
    ])
    expect(parts[0]).toMatchObject({
      op: 'text',
      field: 'body',
      lang: 'en',
      segments: expect.arrayContaining([
        { op: 'remove', text: 'rarely' },
        { op: 'add', text: 'never' },
      ]),
    })
  })

  it('a removed paragraph with no new one sits where the new run ends', () => {
    const parts = changePartsOf(
      'articles',
      doc({ body: lexical('One', 'Two', 'Three') }),
      doc({ body: lexical('One', 'Three') }),
      lookup,
    )
    expect(parts).toEqual([
      {
        op: 'text',
        field: 'body',
        paragraph: 2,
        lang: 'en',
        segments: [{ op: 'remove', text: 'Two' }],
      },
    ])
  })

  it('a cover reads the media rows, from none to one and from one to another', () => {
    expect(
      changePartsOf('articles', doc({ cover_image: null }), doc({ cover_image: 42 }), lookup),
    ).toEqual([{ op: 'cover', from: null, to: { src: '/media/red.jpg', alt: 'A red door' } }])
    expect(
      changePartsOf('courses', doc({ cover_image: 42 }), doc({ cover_image: 57 }), lookup),
    ).toEqual([
      {
        op: 'cover',
        from: { src: '/media/red.jpg', alt: 'A red door' },
        to: { src: '/media/blue.jpg', alt: 'A blue door' },
      },
    ])
  })

  it("people name who was added, removed and kept, under the collection's role", () => {
    expect(
      changePartsOf('courses', doc({ fellows: [1] }), doc({ fellows: [1, 2] }), lookup),
    ).toEqual([{ op: 'people', role: 'fellows', added: ['Bo'], removed: [], kept: ['Ann'] }])
    expect(
      changePartsOf('publications', doc({ editors: [1, 2] }), doc({ editors: [2] }), lookup),
    ).toEqual([{ op: 'people', role: 'editors', added: [], removed: ['Ann'], kept: ['Bo'] }])
  })

  it("a publication's articles are an order part, and a pure reorder counts", () => {
    expect(
      changePartsOf('publications', doc({ articles: [7] }), doc({ articles: [8, 7] }), lookup),
    ).toEqual([
      {
        op: 'order',
        items: [
          { title: 'Eight', from: null, to: 1 },
          { title: 'Seven', from: 1, to: 2 },
        ],
      },
    ])
    const [order] = changePartsOf(
      'publications',
      doc({ articles: [7, 8] }),
      doc({ articles: [8, 7] }),
      lookup,
    )
    expect(order).toMatchObject({
      op: 'order',
      items: [
        { title: 'Eight', from: 2, to: 1 },
        { title: 'Seven', from: 1, to: 2 },
      ],
    })
  })

  it('details collect the subtitle, licence and requested tier in one part', () => {
    expect(
      changePartsOf(
        'publications',
        doc({ subtitle: { en: 'Old' }, license: 'cc_by' }),
        doc({ subtitle: { en: 'New' }, license: 'cc_by_sa' }),
        lookup,
      ),
    ).toEqual([
      {
        op: 'details',
        rows: [
          { field: 'subtitle', from: 'Old', to: 'New' },
          { field: 'licence', from: 'cc_by', to: 'cc_by_sa' },
        ],
      },
    ])
  })

  it('a field with no part, and a change of formatting only, give none', () => {
    expect(
      changePartsOf(
        'courses',
        doc({ language_note: 'Old' }),
        doc({ language_note: 'New' }),
        lookup,
      ),
    ).toEqual([])
    const bold = (text: string, format: number) => ({
      root: {
        type: 'root',
        children: [{ type: 'paragraph', children: [{ type: 'text', text, format }] }],
      },
    })
    expect(
      changePartsOf(
        'articles',
        doc({ body: bold('Same', 0) }),
        doc({ body: bold('Same', 1) }),
        lookup,
      ),
    ).toEqual([])
  })
})

describe('changePartsOf: a course reading list', () => {
  const reading = (...rows: [string, string | { en?: string; ar?: string }][]) =>
    rows.map(([id, title]) => ({ id, type: 'reading', title }))

  it('marks each entry by its row: kept, renamed, added, then the gone ones', () => {
    const base = doc({
      bibliography: reading(['a', 'Arendt'], ['b', { en: 'Fanon' }], ['c', 'Said']),
    })
    const next = doc({
      bibliography: reading(
        ['a', 'Arendt'],
        ['b', { en: 'Fanon, 1961' }],
        ['d', { ar: 'الجبرتي' }],
      ),
    })
    expect(changePartsOf('courses', base, next, lookup)).toEqual([
      {
        op: 'reading',
        lang: 'mixed',
        items: [
          { change: 'kept', title: 'Arendt' },
          { change: 'renamed', title: 'Fanon, 1961', was: 'Fanon' },
          { change: 'added', title: 'الجبرتي' },
          { change: 'removed', title: 'Said' },
        ],
      },
    ])
  })

  it('an Arabic-only rename of a bilingual row is a rename, shown in Arabic', () => {
    const row = (ar: string) => doc({ bibliography: reading(['a', { en: 'Fanon', ar }]) })
    expect(changePartsOf('courses', row('فانون'), row('فرانز فانون'), lookup)).toEqual([
      {
        op: 'reading',
        lang: 'ar',
        items: [{ change: 'renamed', title: 'فرانز فانون', was: 'فانون' }],
      },
    ])
    const sessions = (ar: string) => [{ id: '1', title: { en: 'Opening', ar } }]
    expect(
      entryChanges('sessions', sessions('الافتتاح'), sessions('المقدمة'), String),
    ).toMatchObject({ items: [{ change: 'renamed', title: 'المقدمة', was: 'الافتتاح' }] })
  })

  it('a change of a link, a note or a type alone is an edited entry', () => {
    const row = (more: object) =>
      doc({ bibliography: [{ id: 'a', type: 'reading', title: 'Arendt', ...more }] })
    const base = row({ href: 'https://example.org/a', note: { en: 'ch. 2' } })
    for (const next of [
      row({ href: 'https://example.org/b', note: { en: 'ch. 2' } }),
      row({ href: 'https://example.org/a', note: { en: 'ch. 3' } }),
      row({ type: 'watch', href: 'https://example.org/a', note: { en: 'ch. 2' } }),
    ]) {
      expect(changePartsOf('courses', base, next, lookup)).toEqual([
        { op: 'reading', lang: 'en', items: [{ change: 'edited', title: 'Arendt' }] },
      ])
    }
  })

  it('a new order alone marks each entry that changed order', () => {
    const base = doc({ bibliography: reading(['a', 'Arendt'], ['b', 'Said'], ['c', 'Fanon']) })
    const next = doc({ bibliography: reading(['b', 'Said'], ['a', 'Arendt'], ['c', 'Fanon']) })
    expect(changePartsOf('courses', base, next, lookup)).toEqual([
      {
        op: 'reading',
        lang: 'en',
        items: [
          { change: 'reordered', title: 'Said' },
          { change: 'reordered', title: 'Arendt' },
          { change: 'kept', title: 'Fanon' },
        ],
      },
    ])
  })

  it('a new order of sessions alone is a change too', () => {
    const [a, b] = [
      { id: '1', title: 'Opening' },
      { id: '2', title: 'Maps' },
    ]
    expect(entryChanges('sessions', [a, b], [b, a], String)).toMatchObject({
      items: [{ change: 'reordered' }, { change: 'reordered' }],
    })
  })

  it('a first reading list is all new, and an unchanged one makes no part', () => {
    const list = doc({ bibliography: reading(['a', 'Arendt']) })
    expect(changePartsOf('courses', doc({ bibliography: [] }), list, lookup)).toEqual([
      { op: 'reading', lang: 'en', allNew: true, items: [{ change: 'added', title: 'Arendt' }] },
    ])
    expect(
      changePartsOf('courses', list, doc({ bibliography: reading(['a', 'Arendt']) }), lookup),
    ).toEqual([])
  })
})
