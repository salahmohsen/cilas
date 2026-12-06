import { describe, expect, it } from 'vitest'

import { createScrollTracker, DEAD_ZONE, TOP_ZONE } from './bar-scroll'

const page = {}
const MAX = 5000
const to = (tracker: ReturnType<typeof createScrollTracker>, top: number, source: object = page) =>
  tracker.read({ source, top, max: MAX })

describe('the bar size from scroll positions', () => {
  it('starts full and goes compact after the dead zone of travel down', () => {
    const tracker = createScrollTracker()
    expect(tracker.size).toBe('full')
    to(tracker, 400)
    expect(tracker.size).toBe('compact')
  })

  it('grows again after the dead zone of travel up, and not before', () => {
    const tracker = createScrollTracker()
    to(tracker, 500)
    to(tracker, 500 - DEAD_ZONE + 1)
    expect(tracker.size).toBe('compact')
    to(tracker, 500 - DEAD_ZONE)
    expect(tracker.size).toBe('full')
  })

  it('counts continuous travel only: a turn restarts the count', () => {
    const tracker = createScrollTracker()
    to(tracker, 300)
    to(tracker, 300 - DEAD_ZONE + 2)
    to(tracker, 300)
    to(tracker, 300 - DEAD_ZONE + 2)
    expect(tracker.size).toBe('compact')
  })

  it('stays full near the top, whatever the travel', () => {
    const tracker = createScrollTracker()
    to(tracker, TOP_ZONE)
    expect(tracker.size).toBe('full')
    to(tracker, 600)
    expect(tracker.size).toBe('compact')
    to(tracker, TOP_ZONE)
    expect(tracker.size).toBe('full')
  })

  it('ignores a scroller that did not move up or down', () => {
    const tracker = createScrollTracker()
    to(tracker, 600)
    const board = {}
    for (let i = 0; i < 5; i++) to(tracker, 0, board)
    expect(tracker.size).toBe('compact')
  })

  it('clamps overscroll, so a bounce is not travel', () => {
    const tracker = createScrollTracker()
    to(tracker, MAX)
    expect(tracker.size).toBe('compact')
    tracker.read({ source: page, top: MAX + 80, max: MAX })
    tracker.read({ source: page, top: MAX - 5, max: MAX })
    expect(tracker.size).toBe('compact')
    tracker.read({ source: page, top: -60, max: MAX })
    expect(tracker.size).toBe('full')
  })

  it('set() forces a size and forgets the travel', () => {
    const tracker = createScrollTracker()
    to(tracker, 200)
    tracker.set('full')
    expect(tracker.size).toBe('full')
    to(tracker, 200 + DEAD_ZONE - 1)
    expect(tracker.size).toBe('full')
    to(tracker, 200 + DEAD_ZONE)
    expect(tracker.size).toBe('compact')
  })
})
