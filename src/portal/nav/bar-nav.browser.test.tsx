import { act, cleanup, render, screen } from '@testing-library/react'
import axe from 'axe-core'
import Color from 'colorjs.io'
import { afterEach, describe, expect, it } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'

import '../../components/arc/foundation.css'
import '../theme/tokens.css'
import '../../app/(frontend)/styles.css'
import '../nav/shell-root.css'
import {
  BrowserNavigation,
  createBrowserRouter,
} from '../../../testing/browser-navigation.test-utils'
import { IntlProvider } from '../../../testing/intl.test-utils'
import { emulateMedia } from '../../../testing/media.test-utils'
import { ratio } from '../theme/contrast'
import { BarNav } from './bar-nav'
import { DEAD_ZONE, TOP_ZONE } from './bar-scroll'
import type { PortalNavItem } from './portal-nav'
import type { SpaceLink } from './space-links'

const item = (
  key: PortalNavItem['key'],
  icon: PortalNavItem['icon'],
  href: string,
  group: PortalNavItem['group'],
) => ({ key, labelKey: `nav.${key}`, group, href, icon }) satisfies PortalNavItem

const ITEMS = [
  item('home', 'home', '/tower', 'top'),
  item('inbox', 'inbox', '/tower/inbox', 'top'),
  item('calendar', 'calendar', '/tower/calendar', 'top'),
  item('articles', 'articles', '/tower/articles', 'myWork'),
]
const SPACE = {
  id: 7,
  label: 'Reading circle',
  href: '/en/spaces/reading-circle',
  unread: 0,
  cover: null,
  archived: false,
} satisfies SpaceLink
const VIEW = { width: 390, height: 800 }
const HAIRLINE = 1
const FULL = 56 + HAIRLINE
const COMPACT = 44 + HAIRLINE

const START = window.location.pathname
const go = (path: string, move: 'push' | 'replace' = 'replace') => {
  const url = new URL(window.location.href)
  url.pathname = path
  window.history[move === 'push' ? 'pushState' : 'replaceState']({}, '', url)
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function Tall({ children }: { children?: React.ReactNode }) {
  return (
    <main>
      <div style={{ blockSize: 6000 }} />
      {children}
    </main>
  )
}

const mount = async (
  address: string,
  { locale = 'en', extra }: { locale?: 'en' | 'ar'; extra?: React.ReactNode } = {},
) => {
  await page.viewport(VIEW.width, VIEW.height)
  document.documentElement.setAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
  go(address)
  window.scrollTo(0, 0)
  render(
    <BrowserNavigation browser={createBrowserRouter()}>
      <IntlProvider locale={locale}>
        <div data-portal-shell data-page="spaces">
          <Tall>{extra}</Tall>
          <BarNav
            items={ITEMS.filter((item) => item.group === 'top')}
            sheet={{ items: ITEMS.filter((item) => item.group !== 'top'), spaces: [SPACE] }}
            more={{ ref: null, open: false, onIntent: () => {}, onOpen: () => {} }}
          />
        </div>
      </IntlProvider>
    </BrowserNavigation>,
  )
  await screen.findByRole('navigation')
  window.scrollTo(0, 1)
  await act(() => sleep(60))
}

const bar = () => document.querySelector<HTMLElement>('[data-portal-bar]')!
const mark = (el: Element) => getComputedStyle(el, '::before')
const hasMark = (el: Element) => mark(el).content !== 'none'
const size = () => bar().dataset.size
const shrink = () => Number(bar().style.getPropertyValue('--bar-shrink') || 0)
const scrollTo = async (top: number) => {
  window.scrollTo(0, top)
  await act(() => sleep(60))
}
// WARNING: a bar forced full keeps no positions, so its next scroll reading is only a baseline; under reduced motion a jump is one reading.
const scrollAfterBaseline = async (from: number, to: number) => {
  await scrollTo(from + 1)
  await scrollTo(to)
}
const settled = async (state: 'full' | 'compact') => {
  await expect.poll(size).toBe(state)
  await expect.poll(() => shrink()).toBe(state === 'compact' ? 1 : 0)
}

afterEach(() => {
  cleanup()
  document.documentElement.removeAttribute('dir')
  go(START)
})

describe('the phone bottom bar, scroll states', () => {
  it('shrinks past the dead zone going down and grows going up, flush with the bottom edge', async () => {
    await mount('/en/tower')
    await settled('full')
    expect(bar().getBoundingClientRect().height).toBeCloseTo(FULL, 0)
    await scrollTo(400)
    await settled('compact')
    await expect.poll(() => bar().getBoundingClientRect().height).toBeCloseTo(COMPACT, 0)
    expect(bar().getBoundingClientRect().bottom).toBe(VIEW.height)
    await scrollTo(400 - DEAD_ZONE - 4)
    await settled('full')
    expect(bar().getBoundingClientRect().height).toBeCloseTo(FULL, 0)
    expect(bar().getBoundingClientRect().bottom).toBe(VIEW.height)
  })

  it('waits for the dead zone, in both directions', async () => {
    await mount('/en/tower')
    await scrollTo(400)
    await settled('compact')
    await scrollTo(400 - DEAD_ZONE + 6)
    expect(size()).toBe('compact')
    await scrollTo(400 - DEAD_ZONE - 6)
    await settled('full')
    await scrollTo(400 - DEAD_ZONE - 6 + DEAD_ZONE - 6)
    expect(size()).toBe('full')
  })

  it('stays full near the top of the page', async () => {
    await mount('/en/tower')
    await scrollTo(TOP_ZONE - 4)
    expect(size()).toBe('full')
    expect(shrink()).toBe(0)
  })

  it('follows a scroller inside the page, and not a sideways one', async () => {
    await mount('/en/tower', {
      extra: (
        <>
          <div data-testid="rows" style={{ blockSize: 200, overflow: 'auto' }}>
            <div style={{ blockSize: 2000 }} />
          </div>
          <div data-testid="board" style={{ inlineSize: 200, overflow: 'auto' }}>
            <div style={{ inlineSize: 3000, blockSize: 20 }} />
          </div>
        </>
      ),
    })
    const board = screen.getByTestId('board')
    board.scrollLeft = 900
    await act(() => sleep(60))
    expect(size()).toBe('full')
    const rows = screen.getByTestId('rows')
    rows.scrollTop = 1
    await act(() => sleep(60))
    rows.scrollTop = 300
    await settled('compact')
  })

  it('does not shrink for a scroller that mounts scrolled', async () => {
    await mount('/en/tower', {
      extra: (
        <div data-testid="late" style={{ blockSize: 200, overflow: 'auto' }}>
          <div style={{ blockSize: 2000 }} />
        </div>
      ),
    })
    screen.getByTestId('late').scrollTop = 1500
    await act(() => sleep(60))
    expect(size()).toBe('full')
  })

  it('listens for scrolling only where the bar shows, not beside the sidebar', async () => {
    await mount('/en/tower')
    await page.viewport(1000, VIEW.height)
    await scrollTo(600)
    expect(size()).toBe('full')
    await page.viewport(VIEW.width, VIEW.height)
    await scrollTo(1)
    await scrollTo(600)
    await settled('compact')
  })

  it('ignores a dialog that scrolls', async () => {
    await mount('/en/tower', {
      extra: (
        <div role="dialog" data-testid="sheet" style={{ blockSize: 200, overflow: 'auto' }}>
          <div style={{ blockSize: 2000 }} />
        </div>
      ),
    })
    screen.getByTestId('sheet').scrollTop = 600
    await act(() => sleep(60))
    expect(size()).toBe('full')
  })

  it('comes back full on a tap, on keyboard focus and on a page change', async () => {
    await mount('/en/tower')
    await scrollTo(400)
    await settled('compact')
    await userEvent.click(screen.getByRole('button', { name: 'More' }))
    await settled('full')

    await scrollAfterBaseline(400, 900)
    await settled('compact')
    await userEvent.keyboard('{Tab}')
    await userEvent.keyboard('{Tab}')
    expect(bar().contains(document.activeElement)).toBe(true)
    await settled('full')

    await scrollAfterBaseline(900, 1500)
    await settled('compact')
    await act(async () => {
      go('/en/tower/inbox', 'push')
      await sleep(60)
    })
    await settled('full')
  })

  it('never goes under 44 px, and hides the label by opacity only', async () => {
    await mount('/en/tower')
    await scrollTo(400)
    await settled('compact')
    for (const target of [...bar().querySelectorAll<HTMLElement>('a, button')]) {
      const { width, height } = target.getBoundingClientRect()
      expect(height, target.outerHTML.slice(0, 60)).toBeGreaterThanOrEqual(44)
      expect(width).toBeGreaterThanOrEqual(44)
    }
    const label = screen.getByRole('button', { name: 'More' }).querySelector('span')!
    await expect.poll(() => getComputedStyle(label).opacity).toBe('0')
    expect(getComputedStyle(label).display).not.toBe('none')
    expect(screen.getByRole('link', { name: 'Home' })).toBeVisible()
  })
})

describe('the phone bottom bar, motion', () => {
  const sample = async (move: () => Promise<void>, frames = 40) => {
    const values: number[] = []
    const watch = (async () => {
      for (let i = 0; i < frames; i++) {
        values.push(shrink())
        await new Promise((resolve) => requestAnimationFrame(resolve))
      }
    })()
    await move()
    await watch
    return values
  }

  it('springs with no overshoot, and a reversal continues from where the bar is', async () => {
    await emulateMedia({ 'prefers-reduced-motion': 'no-preference' })
    await mount('/en/tower')
    await scrollTo(400)
    const values = await sample(async () => {
      await sleep(100)
      window.scrollTo(0, 300)
    }, 60)
    expect(Math.max(...values)).toBeLessThanOrEqual(1)
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0)
    expect(values.some((v) => v > 0.05 && v < 0.95)).toBe(true)
    const jumps = values.slice(1).map((v, i) => Math.abs(v - values[i]!))
    expect(Math.max(...jumps)).toBeLessThan(0.4)
  })

  it('changes at once under reduced motion', async () => {
    await emulateMedia({ 'prefers-reduced-motion': 'reduce' })
    await mount('/en/tower')
    const values = await sample(async () => {
      window.scrollTo(0, 400)
      await sleep(300)
    })
    expect(new Set(values.map((v) => v.toFixed(2)))).toEqual(new Set(['0.00', '1.00']))
    expect(getComputedStyle(screen.getByRole('button', { name: 'More' })).transitionDuration).toBe(
      '0s',
    )
  })
})

describe('the phone bottom bar, the current item', () => {
  const link = (name: string) => screen.getByRole('link', { name: new RegExp(`^${name}`) })
  const more = () => screen.getByRole('button', { name: 'More' })

  it('marks the open page with the ink, weight 500 and a short mark on the top edge, no shape behind it', async () => {
    await mount('/en/tower/inbox')
    const current = link('Inbox')
    expect(current).toHaveAttribute('aria-current', 'page')
    expect(link('Home')).not.toHaveAttribute('aria-current')
    expect(more()).not.toHaveAttribute('aria-current')
    const [now, idle] = [getComputedStyle(current), getComputedStyle(link('Home'))]
    expect(now.fontWeight).toBe('500')
    expect(idle.fontWeight).toBe('400')
    expect(now.color).not.toBe(idle.color)
    expect(now.backgroundColor).toBe('rgba(0, 0, 0, 0)')
    expect(hasMark(current)).toBe(true)
    expect(hasMark(link('Home'))).toBe(false)
    expect(mark(current).width).toBe('24px')
    expect(mark(current).backgroundColor).toBe(now.color)
    const [top, slot] = [bar().getBoundingClientRect(), current.getBoundingClientRect()]
    expect(slot.top - top.top).toBeLessThanOrEqual(1)
  })

  it('moves the mark at once to the item that becomes current', async () => {
    await mount('/en/tower')
    expect(hasMark(link('Home'))).toBe(true)
    await act(async () => {
      go('/en/tower/calendar', 'push')
      await expect.poll(() => link('Calendar').hasAttribute('aria-current')).toBe(true)
    })
    expect(hasMark(link('Calendar'))).toBe(true)
    expect(hasMark(link('Home'))).toBe(false)
  })

  it('keeps the longest label inside its slot', async () => {
    await mount('/en/tower/calendar')
    const label = link('Calendar').querySelector<HTMLElement>('span[aria-hidden]')!
    const text = document.createRange()
    text.selectNodeContents(label)
    const [ink, slot] = [text.getBoundingClientRect(), link('Calendar').getBoundingClientRect()]
    expect(ink.left).toBeGreaterThanOrEqual(slot.left)
    expect(ink.right).toBeLessThanOrEqual(slot.right)
  })

  it('has no mark for a page the bar does not hold', async () => {
    await mount('/en/tower/review/3')
    for (const target of bar().querySelectorAll('a, button')) expect(hasMark(target)).toBe(false)
  })

  it('marks More when the page lives in the sheet, and no top item', async () => {
    await mount('/en/tower/articles')
    expect(more()).toHaveAttribute('aria-current', 'true')
    expect(hasMark(more())).toBe(true)
    for (const name of ['Home', 'Inbox', 'Calendar'])
      expect(link(name)).not.toHaveAttribute('aria-current')
  })

  it('marks More when the page is a space of the sheet', async () => {
    await mount('/en/spaces/reading-circle/discussion')
    expect(more()).toHaveAttribute('aria-current', 'true')
  })

  it.each(['/en/tower/review/3', '/en/tower/preview/9'])(
    'does not mark More for %s, which no top item or sheet row matches',
    async (path) => {
      await mount(path)
      expect(more()).not.toHaveAttribute('aria-current')
    },
  )

  it('passes axe with More current', async () => {
    await mount('/en/tower/articles')
    const { violations } = await axe.run(bar())
    expect(violations.map((violation) => violation.id)).toEqual([])
  })

  it('reads in the text direction', async () => {
    await mount('/en/tower', { locale: 'ar' })
    const first = bar().querySelector('a')!.getBoundingClientRect()
    const last = bar().querySelector('button')!.getBoundingClientRect()
    expect(first.left).toBeGreaterThan(last.left)
  })
})

describe('the phone bottom bar, surface', () => {
  it('is docked flat on the bottom edge: full width, the page ground, a top hairline, no blur, shadow or corner', async () => {
    await emulateMedia({ 'prefers-reduced-transparency': 'no-preference' })
    await mount('/en/tower')
    const box = bar().getBoundingClientRect()
    expect([box.left, box.right, box.bottom]).toEqual([0, VIEW.width, VIEW.height])
    const style = getComputedStyle(bar())
    expect(style.position).toBe('fixed')
    expect(style.backgroundColor).toBe(getComputedStyle(document.body).backgroundColor)
    expect(style.borderTopWidth).toBe('1px')
    expect(style.borderTopColor).not.toBe(style.backgroundColor)
    expect([style.borderBottomWidth, style.borderLeftWidth, style.borderRightWidth]).toEqual([
      '0px',
      '0px',
      '0px',
    ])
    expect(style.backdropFilter).toBe('none')
    expect(style.boxShadow).toBe('none')
    expect(style.borderTopLeftRadius).toBe('0px')
    expect(style.borderTopRightRadius).toBe('0px')
  })

  it('shares the row out evenly, each item at least 44px', async () => {
    await mount('/en/tower')
    const targets = [...bar().querySelectorAll<HTMLElement>('a, button')]
    expect(targets).toHaveLength(4)
    for (const target of targets) {
      const { width, height } = target.getBoundingClientRect()
      expect(width).toBeCloseTo(VIEW.width / 4, 0)
      expect(height).toBeGreaterThanOrEqual(44)
    }
    const icon = bar().querySelector('svg')!
    expect(icon.getBoundingClientRect().width).toBe(22)
    expect(getComputedStyle(icon).translate).toBe('0px -8px')
  })

  it.each(['light', 'dark'])('keeps every label at 4.5:1 on the bar, %s', async (theme) => {
    document.documentElement.setAttribute('data-theme', theme)
    try {
      await mount('/en/tower/inbox')
      const ground = getComputedStyle(bar()).backgroundColor
      for (const target of bar().querySelectorAll('a, button'))
        expect(
          ratio(new Color(getComputedStyle(target).color), new Color(ground)),
        ).toBeGreaterThanOrEqual(4.5)
    } finally {
      document.documentElement.removeAttribute('data-theme')
    }
  })

  it('reserves its full height whatever its size, so the end of the page is never under it, and gives it back when hidden', async () => {
    await mount('/en/tower', {
      extra: (
        <div style={{ paddingBlockEnd: 'var(--portal-bar-height)' }}>
          <p data-testid="last">The end of the page</p>
        </div>
      ),
    })
    const probe = document.createElement('div')
    document.body.append(probe)
    probe.style.blockSize = 'var(--portal-bar-height)'
    const reserved = () => probe.getBoundingClientRect().height
    expect(reserved()).toBe(FULL)
    window.scrollTo(0, document.documentElement.scrollHeight)
    await act(() => sleep(60))
    await settled('compact')
    expect(reserved()).toBe(FULL)
    expect(screen.getByTestId('last').getBoundingClientRect().bottom).toBeLessThanOrEqual(
      bar().getBoundingClientRect().top,
    )
    const marker = document.createElement('div')
    marker.setAttribute('data-portal-bar-hidden', '')
    document.body.append(marker)
    expect(reserved()).toBe(0)
    expect(getComputedStyle(bar()).display).toBe('none')
    marker.remove()
    probe.remove()
  })

  it('steps aside under a finger while a text field has focus, so the keyboard never lifts it over the field', async () => {
    await cdp().send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 })
    try {
      await expect.poll(() => matchMedia('(pointer: coarse)').matches).toBe(true)
      await mount('/en/tower', {
        extra: (
          <>
            <input aria-label="Search" />
            <input type="checkbox" aria-label="Done" />
          </>
        ),
      })
      expect(getComputedStyle(bar()).display).not.toBe('none')
      screen.getByRole('checkbox', { name: 'Done' }).focus()
      expect(getComputedStyle(bar()).display).not.toBe('none')
      screen.getByRole('textbox', { name: 'Search' }).focus()
      expect(getComputedStyle(bar()).display).toBe('none')
      screen.getByRole('textbox', { name: 'Search' }).blur()
      expect(getComputedStyle(bar()).display).not.toBe('none')
    } finally {
      await cdp().send('Emulation.setTouchEmulationEnabled', { enabled: false })
    }
  })

  it('stays with a mouse while a text field has focus', async () => {
    await mount('/en/tower', { extra: <input aria-label="Search" /> })
    screen.getByRole('textbox', { name: 'Search' }).focus()
    expect(getComputedStyle(bar()).display).not.toBe('none')
  })
})
