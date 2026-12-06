import { act, cleanup, renderHook } from '@testing-library/react'
import type { ReactElement } from 'react'
import { afterEach, describe, expect, it } from 'vitest'

import type { CalendarItem } from '@/lib/calendar-items'

import type { ScheduleSaveText } from './schedule-save-text'
import { useScheduleDrafts } from './use-schedule-drafts'

afterEach(() => cleanup())

const item = (id: string) => ({ id, version: 'v1' }) as CalendarItem

describe('the unsaved details', () => {
  it('forgets only the items it is told to drop', () => {
    const { result } = renderHook(() => useScheduleDrafts({} as ScheduleSaveText, 'en'))
    for (const id of ['a', 'b']) {
      act(() => result.current.open(item(id)))
      const drawer = result.current.drawer as ReactElement<{ onDelete: () => void }>
      act(() => drawer.props.onDelete())
    }
    act(() => result.current.drop(['b']))
    expect([...result.current.drafts.keys()]).toEqual(['a'])
  })
})
