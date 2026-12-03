import { describe, expect, it } from 'vitest'

import { diffBaseId, reviewDiff, type FieldChange } from './review-diff'
import type { ReviewedDoc } from './review-status'

const lexical = (...paragraphs: string[]) => ({
  root: {
    type: 'root',
    children: paragraphs.map((text, index) => ({
      type: 'paragraph',
      id: `node-${index}-${Math.random()}`,
      children: [{ type: 'text', text, version: 1 }],
    })),
  },
})

const doc = (fields: Record<string, unknown>) =>
  ({ id: 1, updatedAt: '2036-01-01T00:00:00.000Z', ...fields }) satisfies ReviewedDoc

const names = new Map([
  ['people:1', 'Ann'],
  ['people:2', 'Bo'],
  ['people:3', 'Cy'],
  ['articles:7', 'Seven'],
  ['articles:8', 'Eight'],
  ['media:42', 'A red door'],
  ['media:57', 'A blue door'],
])

const changesOf = (result: ReturnType<typeof reviewDiff>) => {
  if (result.kind !== 'changes') throw new Error(`expected changes, got ${result.kind}`)
  return result.changes satisfies FieldChange[]
}

describe('reviewDiff', () => {
  it('reports a title changed in Arabic only, with both values', () => {
    const base = doc({ title: { en: 'Same', ar: 'قديم' } })
    const next = doc({ title: { en: 'Same', ar: 'جديد' } })
    expect(changesOf(reviewDiff('articles', base, next, names))).toEqual([
      { field: 'title', locale: 'ar', kind: 'text', before: 'قديم', after: 'جديد' },
    ])
  })

  it('reports a plain text field with no locale', () => {
    expect(
      changesOf(
        reviewDiff('courses', doc({ language_note: 'Old' }), doc({ language_note: 'New' }), names),
      ),
    ).toEqual([{ field: 'language_note', locale: null, kind: 'text', before: 'Old', after: 'New' }])
  })

  it('gives a select its stored values, so the page can write the labels', () => {
    expect(
      changesOf(
        reviewDiff(
          'courses',
          doc({ course_type: 'THEMATIC', location: ['OFFLINE'] }),
          doc({ course_type: 'THEMATIC', location: ['OFFLINE', 'ONLINE'] }),
          names,
        ),
      ),
    ).toEqual([
      { field: 'location', kind: 'options', before: ['OFFLINE'], after: ['OFFLINE', 'ONLINE'] },
    ])
    expect(
      changesOf(
        reviewDiff(
          'articles',
          doc({ requested_tier: 'community' }),
          doc({ requested_tier: 'public' }),
          names,
        ),
      ),
    ).toEqual([
      { field: 'requested_tier', kind: 'options', before: ['community'], after: ['public'] },
    ])
  })

  it('names related articles, the cover image and the tags instead of showing ids', () => {
    expect(
      changesOf(
        reviewDiff(
          'articles',
          doc({
            related_articles: [7],
            cover_image: 42,
            tags: [{ id: 'a', tag: 'love' }],
          }),
          doc({
            related_articles: [7, { id: 8 }],
            cover_image: { id: 57 },
            tags: [
              { id: 'a', tag: 'love' },
              { id: 'b', tag: 'rain' },
            ],
          }),
          names,
        ),
      ),
    ).toEqual([
      { field: 'cover_image', kind: 'list', added: ['A blue door'], removed: ['A red door'] },
      { field: 'tags', kind: 'list', added: ['rain'], removed: [] },
      { field: 'related_articles', kind: 'list', added: ['Eight'], removed: [] },
    ])
  })

  it('says so when only the formatting or a link differs', () => {
    const body = (marks: { format?: number; url?: string }) => ({
      root: {
        type: 'root',
        children: [
          {
            type: 'paragraph',
            children: [
              { type: 'text', text: 'Read ', format: marks.format ?? 0 },
              {
                type: 'link',
                fields: { url: marks.url ?? 'https://a.test' },
                children: [{ type: 'text', text: 'this' }],
              },
            ],
          },
        ],
      },
    })
    expect(
      changesOf(
        reviewDiff('articles', doc({ body: body({}) }), doc({ body: body({ format: 1 }) }), names),
      ),
    ).toEqual([{ field: 'body', locale: null, kind: 'formatting' }])
    expect(
      changesOf(
        reviewDiff(
          'articles',
          doc({ body: body({}) }),
          doc({ body: body({ url: 'https://b.test' }) }),
          names,
        ),
      ),
    ).toEqual([{ field: 'body', locale: null, kind: 'formatting' }])
  })

  it('shows a block that differs only in its fields', () => {
    const body = (label: string) => ({
      root: {
        type: 'root',
        children: [{ type: 'block', fields: { id: 'x', label } }],
      },
    })
    const [change] = changesOf(
      reviewDiff('articles', doc({ body: body('One') }), doc({ body: body('Two') }), names),
    )
    expect(change).toMatchObject({ field: 'body', kind: 'richText' })
  })

  it('treats an empty string and a missing value as the same', () => {
    expect(
      changesOf(
        reviewDiff(
          'courses',
          doc({ subtitle: { en: '' } }),
          doc({ subtitle: { en: null } }),
          names,
        ),
      ),
    ).toEqual([])
  })

  it('diffs a rich text body by paragraph: one changed, one added', () => {
    const base = doc({ body: { en: lexical('One', 'Two', 'Three') } })
    const next = doc({ body: { en: lexical('One', 'Two changed', 'Three', 'Four') } })
    expect(changesOf(reviewDiff('articles', base, next, names))).toEqual([
      {
        field: 'body',
        locale: 'en',
        kind: 'richText',
        hunks: [
          { at: 1, removed: ['Two'], added: ['Two changed'] },
          { at: 3, removed: [], added: ['Four'] },
        ],
      },
    ])
  })

  it('joins the text nodes of one block and keeps nested list text apart', () => {
    const richer = (tail: string) => ({
      root: {
        type: 'root',
        children: [
          {
            type: 'paragraph',
            children: [
              { type: 'text', text: 'Hello ' },
              { type: 'link', children: [{ type: 'text', text: 'world' }] },
            ],
          },
          {
            type: 'list',
            children: [
              { type: 'listitem', children: [{ type: 'text', text: 'a' }] },
              { type: 'listitem', children: [{ type: 'text', text: tail }] },
            ],
          },
        ],
      },
    })
    const [change] = changesOf(
      reviewDiff('articles', doc({ body: richer('b') }), doc({ body: richer('c') }), names),
    )
    expect(change).toEqual({
      field: 'body',
      locale: null,
      kind: 'richText',
      hunks: [{ at: 1, removed: ['a\nb'], added: ['a\nc'] }],
    })
  })

  it('gives no change when only the node ids differ', () => {
    const base = doc({ body: { en: lexical('One', 'Two') }, title: { en: 'T' } })
    const next = doc({ body: { en: lexical('One', 'Two') }, title: { en: 'T' } })
    expect(changesOf(reviewDiff('articles', base, next, names))).toEqual([])
  })

  it('names the fellows added and removed', () => {
    const base = doc({ fellows: [1, 2] })
    const next = doc({ fellows: [2, { id: 3 }] })
    expect(changesOf(reviewDiff('courses', base, next, names))).toEqual([
      { field: 'fellows', kind: 'list', added: ['Cy'], removed: ['Ann'] },
    ])
  })

  it('ignores the order of the fellows', () => {
    expect(
      changesOf(reviewDiff('courses', doc({ fellows: [1, 2] }), doc({ fellows: [2, 1] }), names)),
    ).toEqual([])
  })

  it('compares only the reviewed fields', () => {
    expect(
      changesOf(
        reviewDiff('articles', doc({ slug: 'a', updatedAt: 'x' }), doc({ slug: 'b' }), names),
      ),
    ).toEqual([])
  })

  it('gives pruned when the base could not be read', () => {
    expect(reviewDiff('articles', null, doc({ title: { en: 'x' } }), names)).toEqual({
      kind: 'pruned',
    })
  })
})

describe('diffBaseId', () => {
  const event = (to: string, version: number | null) => ({ to, version }) as never

  it('uses the latest changes_requested row after two rounds', () => {
    expect(
      diffBaseId(
        [
          event('submitted', 10),
          event('changes_requested', 11),
          event('submitted', 12),
          event('changes_requested', 13),
          event('submitted', 14),
        ],
        false,
      ),
    ).toBe(13)
  })

  it('uses the live row for a live document', () => {
    expect(diffBaseId([event('changes_requested', 11)], true)).toBe('live')
  })

  it('gives null for a first submission', () => {
    expect(diffBaseId([event('submitted', 10)], false)).toBeNull()
    expect(diffBaseId([], false)).toBeNull()
  })

  it('gives null when the row names no version', () => {
    expect(diffBaseId([event('changes_requested', null)], false)).toBeNull()
  })
})
