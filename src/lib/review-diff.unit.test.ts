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
  [1, 'Ann'],
  [2, 'Bo'],
  [3, 'Cy'],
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
        reviewDiff(
          'articles',
          doc({ requested_tier: 'community' }),
          doc({ requested_tier: 'public' }),
          names,
        ),
      ),
    ).toEqual([
      { field: 'requested_tier', locale: null, kind: 'text', before: 'community', after: 'public' },
    ])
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
          { removed: ['Two'], added: ['Two changed'] },
          { removed: [], added: ['Four'] },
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
      hunks: [{ removed: ['a\nb'], added: ['a\nc'] }],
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
      { field: 'fellows', kind: 'people', added: ['Cy'], removed: ['Ann'] },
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
