import { act, cleanup, render, screen } from '@testing-library/react'
import axe from 'axe-core'
import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'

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
import { BarNav } from './bar-nav'
import { DEAD_ZONE, TOP_ZONE } from './bar-scroll'
import type { PortalNavItem } from './portal-nav'
import type { SpaceLink } from './space-links'

const item = (
  key: PortalNavItem['key'],
  icon: PortalNavItem['icon'],
  href: string,
  group: PortalNavItem['group'],
) => ({ key, labelKey: `nav.${key}`, group, href, icon, external: false }) satisfies PortalNavItem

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
const FULL = 62
const COMPACT = 48
const SLOT = 59
const LIFT = 22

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
const group = () => bar().firstElementChild as HTMLElement
const glass = () => group().children[0] as HTMLElement
const pill = () => group().children[1] as HTMLElement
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
  it('shrinks past the dead zone going down and grows going up, the bottom edge staying put', async () => {
    await mount('/en/tower')
    await settled('full')
    expect(group().getBoundingClientRect().height).toBeCloseTo(FULL, 0)
    await scrollTo(400)
    await settled('compact')
    await expect.poll(() => group().getBoundingClientRect().height).toBeCloseTo(COMPACT, 0)
    expect(group().getBoundingClientRect().bottom).toBe(VIEW.height - LIFT)
    await scrollTo(400 - DEAD_ZONE - 4)
    await settled('full')
    expect(group().getBoundingClientRect().height).toBeCloseTo(FULL, 0)
    expect(group().getBoundingClientRect().bottom).toBe(VIEW.height - LIFT)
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
    await userEvent.click(group(), { position: { x: 2, y: 24 } })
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

  it('marks the open page with the pill behind it and the ink on its label', async () => {
    await emulateMedia({ 'prefers-reduced-motion': 'no-preference' })
    await mount('/en/tower/inbox')
    const current = link('Inbox')
    expect(current).toHaveAttribute('aria-current', 'page')
    expect(link('Home')).not.toHaveAttribute('aria-current')
    expect(more()).not.toHaveAttribute('aria-current')
    const [now, idle] = [getComputedStyle(current), getComputedStyle(link('Home'))]
    expect(now.fontWeight).toBe('500')
    expect(idle.fontWeight).toBe('400')
    expect(now.color).not.toBe(idle.color)
    const [behind, under] = [pill().getBoundingClientRect(), current.getBoundingClientRect()]
    expect(behind.left).toBeCloseTo(under.left, 0)
    expect(behind.width).toBeCloseTo(under.width, 0)
    expect(getComputedStyle(pill()).backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
    expect(getComputedStyle(pill()).boxShadow).toMatch(/inset.* 0px 0px 0px 1px|1px inset/)
    expect(getComputedStyle(current).backgroundColor).toBe('rgba(0, 0, 0, 0)')
  })

  const navigate = async (path: string) => {
    const name = path.endsWith('calendar') ? 'Calendar' : 'Home'
    await act(async () => {
      go(path, 'push')
      await expect.poll(() => link(name).hasAttribute('aria-current')).toBe(true)
    })
  }
  const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve))

  it('puts the pill on the item that becomes current in the first frame under reduced motion', async () => {
    await emulateMedia({ 'prefers-reduced-motion': 'reduce' })
    // WARNING: motion learns the preference from a change listener; mounting before it hears the change leaves the bar springing.
    await expect.poll(() => matchMedia('(prefers-reduced-motion: reduce)').matches).toBe(true)
    await sleep(50)
    await mount('/en/tower')
    expect(pill().getBoundingClientRect().left).toBeCloseTo(
      link('Home').getBoundingClientRect().left,
      0,
    )
    await navigate('/en/tower/calendar')
    await nextFrame()
    expect(pill().getBoundingClientRect().left).toBeCloseTo(
      link('Calendar').getBoundingClientRect().left,
      0,
    )
  })

  it('shows the pill at its new place, not sliding in from the first item, after a page the bar does not hold', async () => {
    await emulateMedia({ 'prefers-reduced-motion': 'no-preference' })
    await mount('/en/tower/review/3')
    await navigate('/en/tower/calendar')
    await nextFrame()
    expect(pill().getBoundingClientRect().left).toBeCloseTo(
      link('Calendar').getBoundingClientRect().left,
      0,
    )
  })

  it('fades out where the pill was heading when a move ends on a page the bar does not hold', async () => {
    await emulateMedia({ 'prefers-reduced-motion': 'no-preference' })
    await mount('/en/tower')
    await navigate('/en/tower/calendar')
    await act(async () => {
      go('/en/tower/review/3', 'push')
      await sleep(30)
    })
    expect(pill()).toHaveAttribute('data-hidden')
    expect(pill().getBoundingClientRect().left).toBeCloseTo(
      link('Calendar').getBoundingClientRect().left,
      0,
    )
  })

  it('springs the pill across, and stretches it on the way', async () => {
    await emulateMedia({ 'prefers-reduced-motion': 'no-preference' })
    await mount('/en/tower')
    const widths: number[] = []
    const lefts: number[] = []
    await act(async () => {
      go('/en/tower/calendar', 'push')
      for (let i = 0; i < 40; i++) {
        widths.push(pill().getBoundingClientRect().width)
        lefts.push(pill().getBoundingClientRect().left)
        await new Promise((resolve) => requestAnimationFrame(resolve))
      }
    })
    const target = link('Calendar').getBoundingClientRect().left
    expect(Math.max(...widths)).toBeGreaterThan(SLOT + 6)
    expect(Math.max(...lefts)).toBeLessThanOrEqual(target + 1)
    expect(lefts.some((x) => x > lefts[0]! + 5 && x < target - 5)).toBe(true)
  })

  it('keeps the longest label inside the pill corners', async () => {
    await emulateMedia({ 'prefers-reduced-motion': 'reduce' })
    await mount('/en/tower/calendar')
    const label = link('Calendar').querySelector<HTMLElement>('span[aria-hidden]')!
    const text = document.createRange()
    text.selectNodeContents(label)
    const [ink, shape] = [text.getBoundingClientRect(), pill().getBoundingClientRect()]
    const radius = Number.parseFloat(getComputedStyle(pill()).borderRadius)
    const room = (rise: number) => radius - Math.sqrt(radius ** 2 - (radius - rise) ** 2)
    const rise = shape.bottom - ink.bottom
    expect(ink.left - shape.left).toBeGreaterThanOrEqual(rise < radius ? room(rise) : 0)
    expect(shape.right - ink.right).toBeGreaterThanOrEqual(rise < radius ? room(rise) : 0)
  })

  it('puts the pill on the first item in Arabic, where that item is on the right', async () => {
    await emulateMedia({ 'prefers-reduced-motion': 'reduce' })
    await mount('/en/tower', { locale: 'ar' })
    const home = bar().querySelector('a')!.getBoundingClientRect()
    expect(pill().getBoundingClientRect().right).toBeCloseTo(home.right, 0)
    expect(pill().getBoundingClientRect().left).toBeGreaterThan(
      bar().querySelector('button')!.getBoundingClientRect().left,
    )
  })

  it('has no pill for a page the bar does not hold', async () => {
    await mount('/en/tower/review/3')
    expect(pill()).toHaveAttribute('data-hidden')
    expect(getComputedStyle(pill()).opacity).toBe('0')
  })

  it('marks More when the page lives in the sheet, and no top item', async () => {
    await mount('/en/tower/articles')
    expect(more()).toHaveAttribute('aria-current', 'true')
    expect(pill().getBoundingClientRect().left).toBeCloseTo(more().getBoundingClientRect().left, 0)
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
  it('floats over the page as a glass pill, with a blur and no border', async () => {
    await emulateMedia({ 'prefers-reduced-transparency': 'no-preference' })
    await mount('/en/tower')
    const style = getComputedStyle(glass())
    expect(style.backdropFilter).toContain('blur(18px)')
    expect(style.borderTopWidth).toBe('0px')
    expect(style.boxShadow).not.toBe('none')
    expect(getComputedStyle(bar()).position).toBe('fixed')
    expect(getComputedStyle(bar()).pointerEvents).toBe('none')
    expect(getComputedStyle(group()).pointerEvents).toBe('auto')
    const box = group().getBoundingClientRect()
    expect(box.bottom).toBe(VIEW.height - LIFT)
    expect(box.left + box.right).toBeCloseTo(VIEW.width, 0)
    expect(getComputedStyle(group()).borderRadius).toBe('20px')
    expect(getComputedStyle(pill()).borderRadius).toBe('16px')
  })

  it('has the measured size: 4 slots of 59 at 390, compact 200 by 48, the pill a slot by 54', async () => {
    await emulateMedia({ 'prefers-reduced-motion': 'reduce' })
    await mount('/en/tower')
    expect(group().getBoundingClientRect().width).toBe(4 * SLOT + 8)
    expect(group().getBoundingClientRect().height).toBe(FULL)
    expect(pill().getBoundingClientRect().width).toBe(SLOT)
    expect(pill().getBoundingClientRect().height).toBe(54)
    const icon = bar().querySelector('svg')!
    expect(icon.getBoundingClientRect().width).toBe(22)
    expect(getComputedStyle(icon).translate).toBe('0px -8px')
    await scrollTo(400)
    await settled('compact')
    expect(group().getBoundingClientRect().width).toBe(4 * 48 + 8)
    expect(group().getBoundingClientRect().height).toBe(COMPACT)
    expect(pill().getBoundingClientRect().height).toBe(40)
    expect(getComputedStyle(icon).translate).toMatch(/^0px( 0px)?$/)
  })

  it.each([
    ['prefers-reduced-transparency', 'reduce'],
    ['prefers-contrast', 'more'],
  ])('is solid for %s: %s', async (feature, value) => {
    await emulateMedia({ [feature]: value })
    await mount('/en/tower')
    const style = getComputedStyle(glass())
    expect(style.backdropFilter).toBe('none')
    expect(style.backgroundColor).not.toMatch(/rgba\(.*, 0\.\d+\)/)
  })

  it('reserves the full height and its lift whatever the bar does, and gives it back when hidden', async () => {
    await mount('/en/tower')
    const probe = document.createElement('div')
    document.body.append(probe)
    probe.style.blockSize = 'var(--portal-bar-height)'
    const reserved = () => probe.getBoundingClientRect().height
    expect(reserved()).toBe(LIFT + FULL + 16)
    await scrollTo(400)
    await settled('compact')
    expect(reserved()).toBe(LIFT + FULL + 16)
    const marker = document.createElement('div')
    marker.setAttribute('data-portal-bar-hidden', '')
    document.body.append(marker)
    expect(reserved()).toBe(0)
    expect(getComputedStyle(bar()).display).toBe('none')
    marker.remove()
    probe.remove()
  })
})
