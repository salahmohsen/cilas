export type BarSize = 'full' | 'compact'

/** Travel in one direction before the bar changes size: --space-6. */
export const DEAD_ZONE = 24

/** Within this distance of the top the bar stays full (Arc's lies between 36 and 40). */
export const TOP_ZONE = 38

/** Where a scroller stands: `source` is the scroller, `top` and `max` its vertical position and end. */
export type ScrollReading = { source: object; top: number; max: number }

const WALLS = 'textarea, dialog, [role="dialog"], [role="alertdialog"], [data-portal-bar]'

/** The vertical position of what scrolled, or null where a scroll must not move the bar. */
export const readScroll = (target: EventTarget | null): ScrollReading | null => {
  if (target === document) {
    const page = document.scrollingElement
    return page
      ? { source: document, top: page.scrollTop, max: page.scrollHeight - page.clientHeight }
      : null
  }
  if (!(target instanceof HTMLElement) || target.closest(WALLS) || !target.closest('main')) {
    return null
  }
  return { source: target, top: target.scrollTop, max: target.scrollHeight - target.clientHeight }
}

/**
 * Turns scroll positions into the bar's size. Only vertical travel counts: a
 * scroller that has not moved up or down (a board scrolling sideways) says
 * nothing. The first reading of a scroller, and the first after `set`, only
 * records where it stands, so a scroller that mounts scrolled or a scroll set
 * by code is not travel. A turn restarts the count, a new scroller restarts it
 * too, and a position past either end is clamped so a bounce cannot read as travel.
 */
export const createScrollTracker = () => {
  let last = new WeakMap<object, number>()
  let size: BarSize = 'full'
  let source: object | null = null
  let run = 0

  return {
    get size() {
      return size
    },
    /** Forces a size and forgets the travel so far. */
    set(next: BarSize) {
      size = next
      run = 0
      last = new WeakMap()
    },
    read({ source: from, top, max }: ScrollReading): BarSize {
      const at = Math.min(Math.max(top, 0), Math.max(max, 0))
      const before = last.get(from)
      last.set(from, at)
      if (before === undefined || at === before) return size
      const delta = at - before
      if (from !== source) {
        source = from
        run = 0
      }
      run = Math.sign(run) === Math.sign(delta) ? run + delta : delta
      if (at <= TOP_ZONE || run <= -DEAD_ZONE) size = 'full'
      else if (run >= DEAD_ZONE) size = 'compact'
      return size
    },
  }
}
