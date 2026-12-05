import { renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { useSessionsGap } from './use-sessions-gap'

type Props = { submitted: boolean; processing: boolean; version: number }

const host = () => {
  const gaps: (string | null | Error)[] = []
  let asked = 0
  const check = async () => {
    const gap = gaps[asked++] ?? null
    if (gap instanceof Error) throw gap
    return gap
  }
  const view = renderHook((props: Props) => useSessionsGap({ ...props, check }), {
    initialProps: { submitted: false, processing: false, version: 1 },
  })
  const form = (props: Partial<Props>) =>
    view.rerender({ submitted: true, processing: false, version: 1, ...props })
  return { gaps, view, form, asked: () => asked }
}

describe('the Sessions message after a refused submit', () => {
  it('stays silent until a submit is refused', () => {
    const { view, asked } = host()
    expect(view.result.current).toBeNull()
    expect(asked()).toBe(0)
  })

  it('asks again after a retry that leaves the form marked submitted', async () => {
    const { gaps, view, form, asked } = host()
    gaps.push('Add at least one session.', null)
    form({})
    await waitFor(() => expect(view.result.current).toBe('Add at least one session.'))
    form({ processing: true })
    expect(asked()).toBe(1)
    form({})
    await waitFor(() => expect(view.result.current).toBeNull())
    expect(asked()).toBe(2)
  })

  it('asks again when the calendar reads new sessions', async () => {
    const { gaps, view, form } = host()
    gaps.push('Add at least one session.', null)
    form({})
    await waitFor(() => expect(view.result.current).toBe('Add at least one session.'))
    form({ version: 2 })
    await waitFor(() => expect(view.result.current).toBeNull())
  })

  it('says that a failed check was not made, and drops it once the form is saved', async () => {
    const { gaps, view, form } = host()
    gaps.push(new Error('down'))
    form({})
    await waitFor(() => expect(view.result.current).toMatch(/could not be checked/))
    form({ submitted: false })
    expect(view.result.current).toBeNull()
  })
})
