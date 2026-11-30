import { describe, expect, it } from 'vitest'

import { type Asked, checkMove, parseCommit, type ReviewTo } from './review-moves'

const updatedAt = '2026-11-30T10:00:00.000Z'

const commit = (body: Record<string, unknown>) => {
  const parsed = parseCommit({ updatedAt, ...body })
  if (!parsed.ok) throw new Error(parsed.message)
  return parsed.commit
}

const legal: [Asked, ReviewTo, string | null][] = [
  ['changes', 'approved', null],
  ['changes', 'approved', 'Well done.'],
  ['changes', 'changes_requested', 'Shorten it.'],
  ['changes', 'rejected', 'Not for us.'],
  ['removal', 'draft', null],
  ['removal', 'rejected', 'It stays.'],
]

describe('review-events: move table', () => {
  it.each(legal)('%s → %s is legal', (asked, to, note) => {
    expect(checkMove(asked, commit({ to, note }), 'articles')).toEqual({ ok: true })
  })

  it.each([
    ['changes', 'draft'],
    ['changes', 'submitted'],
    ['removal', 'approved'],
    ['removal', 'changes_requested'],
  ] as const)('%s → %s names the field to', (asked, to) => {
    const parsed = parseCommit({ to, note: 'A note', updatedAt })
    const result = parsed.ok ? checkMove(asked, parsed.commit, 'articles') : parsed
    expect(result).toMatchObject({ ok: false, field: 'to' })
  })

  it.each([
    ['changes', 'changes_requested'],
    ['changes', 'rejected'],
    ['removal', 'rejected'],
  ] as const)('%s → %s needs a note', (asked, to) => {
    for (const note of [undefined, null, '', '  \n ']) {
      expect(checkMove(asked, commit({ to, note }), 'articles')).toMatchObject({
        ok: false,
        field: 'note',
      })
    }
  })

  it('a course approval needs a cycle; an article approval needs no tier', () => {
    expect(checkMove('changes', commit({ to: 'approved' }), 'courses')).toMatchObject({
      ok: false,
      field: 'cycle',
    })
    expect(checkMove('changes', commit({ to: 'approved', cycle: 3 }), 'courses')).toEqual({
      ok: true,
    })
    expect(checkMove('changes', commit({ to: 'approved' }), 'articles')).toEqual({ ok: true })
    expect(checkMove('removal', commit({ to: 'draft' }), 'courses')).toEqual({ ok: true })
  })
})

describe('review-events: commit body', () => {
  it('trims the note, makes an empty one null, and drops unknown keys', () => {
    expect(commit({ to: 'approved', note: '  hi  ', status: 'x', review: {} })).toStrictEqual({
      to: 'approved',
      note: 'hi',
      tier: null,
      cycle: null,
      updatedAt,
    })
    expect(commit({ to: 'approved', note: '   ' }).note).toBeNull()
  })

  it('keeps tier and cycle, and takes an offset date', () => {
    expect(
      commit({
        to: 'approved',
        tier: 'public',
        cycle: 4,
        updatedAt: '2026-11-30T12:00:00+02:00',
      }),
    ).toMatchObject({ tier: 'public', cycle: 4, updatedAt: '2026-11-30T12:00:00+02:00' })
  })

  it.each([
    ['to', { to: 'published' }],
    ['to', {}],
    ['note', { to: 'approved', note: 4 }],
    ['note', { to: 'approved', note: 'x'.repeat(4001) }],
    ['tier', { to: 'approved', tier: 'owner' }],
    ['tier', { to: 'approved', tier: 'everyone' }],
    ['cycle', { to: 'approved', cycle: 0 }],
    ['cycle', { to: 'approved', cycle: 1.5 }],
    ['cycle', { to: 'approved', cycle: '3' }],
    ['updatedAt', { to: 'approved', updatedAt: 'yesterday' }],
    ['updatedAt', { to: 'approved', updatedAt: undefined }],
  ])('a bad %s is named', (field, body) => {
    expect(parseCommit({ updatedAt, ...body })).toMatchObject({ ok: false, field })
  })

  it('takes a note of 4000 characters', () => {
    expect(commit({ to: 'approved', note: 'x'.repeat(4000) }).note).toHaveLength(4000)
  })

  it.each([null, undefined, 'approved', 7, []])('a body of %o is refused', (raw) => {
    expect(parseCommit(raw)).toMatchObject({ ok: false, field: 'to' })
  })
})
