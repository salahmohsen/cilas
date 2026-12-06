import { describe, expect, it } from 'vitest'

import type { SessionEdit } from '@/lib/session-edit'

import { sampleSchedule, type SampleState } from './sample-schedule'

const course = { kind: 'course', id: 'sample' } as const

const host = (state: SampleState) => {
  const { actions } = sampleSchedule(state, '/request')
  const items = async (locale: string) => {
    const result = await actions.loadCalendarItems(course, locale)
    return result.ok ? result.items : []
  }
  const retitle = (id: string, title: string, locale: string) => {
    const values = { title, cancelled: false } as SessionEdit
    return actions.saveScheduleEdits(
      {
        calendar: { parent: course, changes: [] },
        details: [{ op: 'edit', id, version: 'sample', values }],
      },
      locale,
    )
  }
  return { actions, items, retitle }
}

const titleOf = (items: { id: string; title: string }[], id: string) =>
  items.find((item) => item.id === id)?.title

describe('the sample schedule of the preview', () => {
  it('keeps a saved title in its own content language', async () => {
    const { items, retitle } = host('finished')
    const english = titleOf(await items('en'), '1')
    await retitle('1', 'عنوان جديد', 'ar')
    expect(titleOf(await items('ar'), '1')).toBe('عنوان جديد')
    expect(titleOf(await items('en'), '1')).toBe(english)
  })

  it('applies a saved title to a session added in this visit', async () => {
    const { actions, items, retitle } = host('finished')
    const block = { blockId: 'b', date: '2026-12-01', start_time: '18:00', end_time: '19:00' }
    await actions.saveScheduleEdits(
      {
        calendar: {
          parent: course,
          changes: [{ op: 'create-item', itemId: 'draft', kind: 'session', blocks: [block] }],
        },
        details: [],
      },
      'en',
    )
    await retitle('new:1', 'Extra meeting', 'en')
    expect(titleOf(await items('en'), 'new:1')).toBe('Extra meeting')
  })

  it.each([
    ['admin', false],
    ['finished', true],
  ] as const)('keeps a deleted session for %s: %s', async (state, kept) => {
    const { actions, items } = host(state)
    await actions.saveScheduleEdits(
      {
        calendar: { parent: course, changes: [] },
        details: [{ op: 'delete', id: '1', version: 'sample' }],
      },
      'en',
    )
    expect((await items('en')).some((item) => item.id === '1')).toBe(kept)
  })
})
