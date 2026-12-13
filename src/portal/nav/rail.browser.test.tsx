import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { useState, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'

import '../../components/arc/foundation.css'
import '../../app/(frontend)/skin.css'
import '../theme/tokens.css'
import type { AdminView } from '@/access'
import { UserMenu } from '@/components/arc/user-menu/user-menu'
import { renderWithBrowserNavigation } from '../../../testing/browser-navigation.test-utils'
import { IntlProvider, messagesOf } from '../../../testing/intl.test-utils'
import { emulateMedia } from '../../../testing/media.test-utils'
import { emulatePlatform, resetPlatform } from '../../../testing/platform.test-utils'
import { centerOf, mouse } from '../../../testing/pointer.test-utils'
import { LiveRegion } from '../feedback/announce'
import { FoldShell } from './fold-shell'
import { FoldProvider, useFold } from './fold-state'
import { NextSlot } from './next-slot'
import type { PortalNavItem } from './portal-nav'
import { Rail } from './rail'
import styles from './shell.module.css'
import { Sidebar } from './sidebar'
import { spaceRow } from './space-link.test-utils'

const HOME: PortalNavItem = {
  key: 'home',
  labelKey: 'nav.home',
  group: 'top',
  href: '/tower',
  icon: 'home',
}

const OPEN = 248
const FOLDED = 56

const LANGUAGES = [
  { locale: 'en', dir: 'ltr', toward: -1 },
  { locale: 'ar', dir: 'rtl', toward: 1 },
] as const

type Language = (typeof LANGUAGES)[number]

const NEXT_CARD = (
  <a href="#next" className={styles.nextCard} data-sidebar-next>
    Next session
  </a>
)

const NextCardTall = () => (
  <a href="#next" className={styles.nextCard} style={{ minBlockSize: '12rem' }} data-sidebar-next>
    Next session
  </a>
)

let setCard: (card: ReactNode) => void
function LateCard() {
  const [card, set] = useState<ReactNode>(null)
  setCard = set
  return card
}

function Account({ card = NEXT_CARD }: { card?: ReactNode }) {
  const { restingFolded } = useFold()
  return (
    <footer className={styles.footer}>
      <NextSlot>{card}</NextSlot>
      <div className={styles.tools}>
        <div className={styles.account}>
          <UserMenu user={{ name: 'Nour Hassan' }} sidebar showName={!restingFolded} />
        </div>
      </div>
    </footer>
  )
}

const renderShell = (
  { locale, dir }: Language,
  folded = false,
  card?: ReactNode,
  view: AdminView | null = null,
) => {
  document.documentElement.dir = dir
  return renderWithBrowserNavigation(
    <IntlProvider locale={locale}>
      <LiveRegion />
      <FoldProvider folded={folded} accountId={7}>
        <FoldShell>
          <Rail view={view}>
            <Sidebar items={[HOME]} spaces={[spaceRow({ label: 'Studio' })]} />
            <Account card={card} />
          </Rail>
          <main className={styles.main}>
            <h1>Home</h1>
          </main>
        </FoldShell>
      </FoldProvider>
    </IntlProvider>,
  )
}

const tab = () => document.querySelector<HTMLElement>('[data-portal-fold]')!
const edge = () => document.querySelector<HTMLElement>('[data-portal-rail-edge]')!
const rail = () => document.querySelector<HTMLElement>('[data-portal-rail]')!
const railWidth = () => rail().getBoundingClientRect().width
const expanded = () => tab().getAttribute('aria-expanded')

const shell = () => document.querySelector<HTMLElement>('[data-portal-shell]')!
const moving = () => shell().dataset.foldMoving
const cover = () => document.querySelector<HTMLElement>(`.${styles.cover}`)!
const radiusOf = (element: Element) => parseFloat(getComputedStyle(element).borderTopLeftRadius)

const SQUARE = 0
const CIRCLE = 18

const settled = (width: number) =>
  waitFor(
    () => {
      expect(railWidth()).toBeCloseTo(width, 0)
      expect(moving()).toBeUndefined()
    },
    { timeout: 5000 },
  )

const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)))

const dragBy = async (target: Element, dx: number, { flick = false, release = true } = {}) => {
  const start = centerOf(target)
  const since = Date.now()
  await mouse.down(start, since)
  for (let step = 1; step <= 4; step++)
    await mouse.move({ x: start.x + (dx * step) / 4, y: start.y }, since + step * 8)
  const end = { x: start.x + dx, y: start.y }
  const letGo = since + (flick ? 40 : 300)
  if (!flick) await mouse.move(end, letGo - 10)
  await frame()
  if (release) await mouse.up(end, letGo)
  return end
}

const clearCookies = () => {
  for (const pair of document.cookie.split(';')) {
    const name = pair.split('=')[0]!.trim()
    if (name) document.cookie = `${name}=; Path=/; Max-Age=0`
  }
}

beforeEach(async () => {
  await emulatePlatform('Linux')
  await emulateMedia({ 'prefers-reduced-motion': 'no-preference' })
  await page.viewport(1200, 700)
})

afterEach(async () => {
  cleanup()
  clearCookies()
  window.history.replaceState(null, '', '/')
  document.documentElement.removeAttribute('dir')
  await resetPlatform()
})

describe.each(LANGUAGES)('the skip link ($locale)', (language) => {
  const overlap = (a: DOMRect, b: DOMRect) =>
    a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

  it.each([390, 700, 1280])(
    'covers neither the sidebar header nor the title when focused at %ipx',
    async (width) => {
      await page.viewport(width, 800)
      render(
        <a href="#main" className={styles.skip}>
          Skip to content
        </a>,
      )
      renderShell(language)
      await userEvent.keyboard('{Tab}')
      const skip = screen.getByRole('link', { name: 'Skip to content' })
      expect(skip).toHaveFocus()
      await waitFor(() => expect(getComputedStyle(skip).transform).toBe('none'))
      const box = skip.getBoundingClientRect()
      expect(box.bottom).toBeLessThanOrEqual(window.innerHeight)
      for (const covered of [
        ...(width < 700 ? [] : [document.querySelector('[data-portal-rail] > header')!]),
        screen.getByRole('heading', { level: 1 }),
      ]) {
        const target = covered.getBoundingClientRect()
        expect(target.width * target.height).toBeGreaterThan(0)
        expect(overlap(box, target)).toBe(false)
      }
    },
  )
})

describe.each(LANGUAGES)('the shell on a phone ($locale)', (language) => {
  it('shows no sidebar and no logo header, so the page starts at the top', async () => {
    await page.viewport(390, 800)
    renderShell(language)
    expect(rail().checkVisibility()).toBe(false)
    expect(screen.getByRole('main').getBoundingClientRect().top).toBe(0)
  })

  it('keeps the sidebar from 700px up', async () => {
    await page.viewport(768, 800)
    renderShell(language)
    expect(rail().checkVisibility()).toBe(true)
    expect(document.querySelector('[data-portal-workspace]')).toBeVisible()
  })
})

describe.each(LANGUAGES)('the fold tab ($locale)', (language) => {
  const { locale, toward } = language
  const fold = messagesOf[locale].Portal.fold
  const workspace = messagesOf[locale].Portal.workspace
  const words = {
    ...fold,
    portalLabel: workspace.portal,
    portalName: workspace.portal,
    siteName: workspace.site,
    dashboardName: workspace.dashboard,
    portalHint: workspace.portalHint,
    siteHint: workspace.siteHint,
    dashboardHint: workspace.dashboardHint,
  }

  const mark = () => document.querySelector<HTMLElement>('[data-portal-workspace] svg')!
  const icon = () => tab().querySelector('svg')!

  it('open, puts the toggle at the end of the header, beside the area menu', () => {
    renderShell(language)
    const box = tab().getBoundingClientRect()
    const side = rail().getBoundingClientRect()
    expect([box.width, box.height]).toEqual([32, 32])
    expect(box.top - side.top).toBeCloseTo(12, 0)
    expect(toward < 0 ? side.right - box.right : box.left - side.left).toBeCloseTo(10, 0)
    const menu = screen.getByRole('button', { name: words.portalLabel }).getBoundingClientRect()
    expect(menu.height).toBe(36)
    expect(box.top).toBeGreaterThan(menu.top)
    expect(box.bottom).toBeLessThan(menu.bottom)
    expect([icon().getBoundingClientRect().width, icon().getBoundingClientRect().height]).toEqual([
      16, 16,
    ])
    expect(getComputedStyle(icon()).opacity).toBe('1')
  })

  it('folded, covers the mark, which the panel icon replaces while the pointer is on it', async () => {
    renderShell(language, true)
    const box = tab().getBoundingClientRect()
    const side = rail().getBoundingClientRect()
    expect([box.width, box.height]).toEqual([40, 36])
    expect(toward < 0 ? box.left - side.left : side.right - box.right).toBeCloseTo(8, 0)
    const logo = mark().getBoundingClientRect()
    expect(logo.left + logo.width / 2).toBeCloseTo(box.left + box.width / 2, 0)
    expect(getComputedStyle(icon()).opacity).toBe('0')
    expect(getComputedStyle(mark().parentElement!).opacity).toBe('1')
    await userEvent.hover(tab())
    await waitFor(() =>
      expect([
        getComputedStyle(icon()).opacity,
        getComputedStyle(mark().parentElement!).opacity,
      ]).toEqual(['1', '0']),
    )
    expect(tab().contains(document.elementFromPoint(logo.left + 2, logo.top + 12))).toBe(true)
  })

  it('folded, shows the panel icon on keyboard focus too, and leaves the menu out of the tab order', async () => {
    renderShell(language, true)
    await userEvent.tab()
    expect(tab()).toHaveFocus()
    await waitFor(() => expect(getComputedStyle(icon()).opacity).toBe('1'))
    expect(document.querySelector('[data-portal-workspace]')!.closest('[inert]')).not.toBeNull()
  })

  it.each([null, 'student', 'fellow', 'admin'] as const)(
    'names the area with role-tailored descriptions and offers Dashboard when view is %s',
    async (view) => {
      renderShell(language, false, NEXT_CARD, view)
      await userEvent.click(screen.getByRole('button', { name: words.portalLabel }))
      const role = view ?? 'student'
      const portal = await screen.findByRole('menuitem', { name: new RegExp(words.portalName) })
      const site = screen.getByRole('menuitem', { name: new RegExp(words.siteName) })
      expect(portal).toHaveAttribute('href', expect.stringMatching(/\/tower$/))
      expect(site).toHaveAttribute('href', expect.stringMatching(/\/(en|ar)?$/))
      expect(portal.textContent).toContain(words.portalHint[role])
      expect(site.textContent).toContain(words.siteHint[role])
      const dashboard = screen.queryByRole('menuitem', { name: new RegExp(words.dashboardName) })
      if (view === null) {
        expect(dashboard).toBeNull()
      } else {
        expect(dashboard).toHaveAttribute('href', '/admin')
        expect(dashboard!.textContent).toContain(words.dashboardHint[view])
      }
    },
  )

  it('hides the sidebar Next card on Portal Home and shows it on inner Tower pages', () => {
    window.history.replaceState(null, '', `/${locale}/tower`)
    renderShell(language)
    expect(document.querySelector('[data-sidebar-next]')).toBeNull()
    cleanup()
    window.history.replaceState(null, '', `/${locale}/tower/inbox`)
    renderShell(language)
    expect(document.querySelector('[data-sidebar-next]')).toBeVisible()
  })

  it('a click toggles, writes the cookie, announces, and moves the toggle over the mark', async () => {
    renderShell(language)
    await userEvent.click(tab())
    expect(expanded()).toBe('false')
    expect(tab()).toHaveAccessibleName(words.unfold)
    expect(document.cookie).toContain('portal-folded-7=1')
    await waitFor(() =>
      expect(document.querySelector('[data-portal-live]')).toHaveTextContent(words.folded),
    )
    await settled(FOLDED)
    const box = tab().getBoundingClientRect()
    const side = rail().getBoundingClientRect()
    expect(toward < 0 ? box.left - side.left : side.right - box.right).toBeCloseTo(8, 0)
  })

  it('keeps the toggle’s icon out of sight wherever the toggle meets the mark on a close', async () => {
    renderShell(language)
    await userEvent.click(tab())
    let samples = 0
    await reaches(() => {
      if (moving() !== 'closing') return true
      samples++
      const button = tab().getBoundingClientRect()
      const logo = mark().getBoundingClientRect()
      const clear = button.left >= logo.right - 0.5 || button.right <= logo.left + 0.5
      expect(clear).toBe(true)
      if (railWidth() < FOLDED + 0.6 * (OPEN - FOLDED))
        expect(getComputedStyle(icon()).opacity).toBe('0')
      return false
    })
    expect(samples).toBeGreaterThan(3)
    await settled(FOLDED)
    expect(getComputedStyle(icon()).opacity).toBe('0')
    expect(tab().getBoundingClientRect().width).toBe(40)
  })

  it('brings the icon in with the wordmark on an open, clear of the mark', async () => {
    renderShell(language, true)
    await userEvent.click(tab())
    await reaches(() => moving() === 'opening' && railWidth() > 120)
    const button = tab().getBoundingClientRect()
    const logo = mark().getBoundingClientRect()
    expect(button.left >= logo.right - 0.5 || button.right <= logo.left + 0.5).toBe(true)
    expect(getComputedStyle(icon()).opacity).toBe(getComputedStyle(wordmark()).opacity)
    await settled(OPEN)
    expect(getComputedStyle(icon()).opacity).toBe('1')
  })

  it('crossfades the mark and the icon without a blur under reduced motion', async () => {
    await emulateMedia({ 'prefers-reduced-motion': 'reduce' })
    renderShell(language, true)
    expect(getComputedStyle(icon()).filter).toBe('blur(0px)')
  })

  const card = () => document.querySelector<HTMLElement>('[data-sidebar-next]')!
  const sidebar = () => document.querySelector<HTMLElement>(`.${styles.sidebar}`)!
  const viewport = () => document.querySelector<HTMLElement>(`.${styles.navViewport}`)!
  const listEndsAboveCard = () =>
    viewport().getBoundingClientRect().bottom <= card().getBoundingClientRect().top
  const drop = () => new DOMMatrix(getComputedStyle(card()).transform).m42
  const cardOpacity = () => Number(getComputedStyle(card()).opacity)

  it('slides the Next session card away, and gives its room to the list as it goes', async () => {
    renderShell(language)
    const height = sidebar().getBoundingClientRect().height
    expect(listEndsAboveCard()).toBe(true)
    expect(getComputedStyle(card()).transform).toBe('none')
    await userEvent.click(tab())
    await reaches(() => moving() === 'closing' && drop() > 0 && cardOpacity() < 1)
    expect(sidebar().getBoundingClientRect().height).toBeGreaterThan(height)
    expect(listEndsAboveCard()).toBe(true)
    expect(card().closest('[inert]')).not.toBeNull()
    await settled(FOLDED)
    expect(sidebar().getBoundingClientRect().height).toBeGreaterThan(height)
    expect(card().checkVisibility()).toBe(false)
    card().focus()
    expect(card()).not.toHaveFocus()
  })

  it('keeps the open card off the scrolling list on a short screen', async () => {
    await page.viewport(1200, 300)
    renderShell(language)
    expect(viewport().clientHeight).toBeGreaterThanOrEqual(2 * 32)
    expect(listEndsAboveCard()).toBe(true)
    expect(card().closest('footer')).not.toBeNull()
    const box = viewport().getBoundingClientRect()
    const hit = document.elementFromPoint(centerOf(viewport()).x, box.bottom - 2)
    expect(viewport().contains(hit)).toBe(true)
  })

  it('brings the card back from where it is on a reversal', async () => {
    renderShell(language)
    await userEvent.click(tab())
    await reaches(() => moving() === 'closing' && cardOpacity() < 0.8)
    act(() => tab().click())
    await reaches(() => moving() === 'opening' && cardOpacity() > 0 && drop() > 0)
    expect(card().closest('[inert]')).toBeNull()
    await settled(OPEN)
    expect([getComputedStyle(card()).transform, getComputedStyle(card()).opacity]).toEqual([
      'none',
      '1',
    ])
  })

  it('moves the card with the dragged edge', async () => {
    renderShell(language)
    const end = await dragBy(tab(), ((OPEN - FOLDED) / 2) * toward, { release: false })
    expect(cardOpacity()).toBeCloseTo(1 - 0.5 / 0.75, 1)
    expect(drop()).toBeCloseTo((card().offsetHeight * 0.5) / 0.75, -1)
    await mouse.up(end)
  })

  it('hides the card at once, with no slide, under reduced motion', async () => {
    await emulateMedia({ 'prefers-reduced-motion': 'reduce' })
    renderShell(language)
    await userEvent.click(tab())
    await frame()
    expect(card().checkVisibility()).toBe(false)
    expect(getComputedStyle(card()).transform).toBe('none')
  })

  const middleOf = (element: Element) => {
    const box = element.getBoundingClientRect()
    return box.left + box.width / 2
  }
  const homeRow = () => screen.getByRole('link', { name: messagesOf[locale].Portal.nav.home })
  const homeLabel = () => homeRow().querySelector<HTMLElement>(`.${styles.label}`)!
  const wordmark = () => document.querySelector<HTMLElement>(`.${styles.wordmark}`)!
  const iconColumn = () =>
    [
      mark(),
      homeRow().firstElementChild!,
      cover(),
      screen.getByRole('button', { name: /Nour Hassan/ }).firstElementChild!,
    ].map(middleOf)
  const expectColumn = (open: number[]) =>
    iconColumn().forEach((middle, index) => expect(middle).toBeCloseTo(open[index]!, 1))
  const reaches = (test: () => boolean) =>
    waitFor(() => expect(test()).toBe(true), { interval: 5, timeout: 2000 })

  it('keeps the logo, the icons, the covers and the avatar in one column, open, folded and in motion', async () => {
    renderShell(language)
    const open = iconColumn()
    await userEvent.click(tab())
    await reaches(() => railWidth() < 200 && railWidth() > 100)
    expectColumn(open)
    await settled(FOLDED)
    expectColumn(open)
    await userEvent.click(tab())
    await reaches(() => railWidth() > 120 && railWidth() < 220)
    expectColumn(open)
    await settled(OPEN)
    expectColumn(open)
  })

  const avatar = () => screen.getByRole('button', { name: /Nour Hassan/ }).firstElementChild!
  it.each([
    ['opens', true, OPEN],
    ['folds', false, FOLDED],
  ])(
    'moves the avatar down or up only as the rail %s, never when it comes to rest',
    async (_way, folded, width) => {
      renderShell(language, folded)
      await userEvent.click(tab())
      await frame()
      const moved = avatar().getBoundingClientRect().top
      await settled(width)
      expect(avatar().getBoundingClientRect().top).toBe(moved)
    },
  )

  it('lays the rows out once at the open width while it moves, cut to the rail', async () => {
    renderShell(language)
    const width = homeRow().getBoundingClientRect().width
    const label = homeLabel().getBoundingClientRect().width
    await userEvent.click(tab())
    await reaches(() => railWidth() < 180 && moving() === 'closing')
    expect(homeRow().getBoundingClientRect().width).toBeCloseTo(width, 0)
    expect(homeLabel().getBoundingClientRect().width).toBeCloseTo(label, 0)
    const [, endInset, , startInset] = getComputedStyle(homeRow())
      .clipPath.replace(/^inset\(| round.*$/g, '')
      .split(' ')
      .map(parseFloat)
    expect(toward < 0 ? endInset : startInset).toBeGreaterThan(40)
  })

  it('takes the words out first and without a slide on a close', async () => {
    renderShell(language)
    await userEvent.click(tab())
    await reaches(() => railWidth() < FOLDED + 0.6 * (OPEN - FOLDED) && moving() === 'closing')
    for (const words of [homeLabel(), wordmark()]) {
      const style = getComputedStyle(words)
      expect([style.opacity, style.translate, style.filter]).toEqual(['0', 'none', 'none'])
    }
  })

  it('brings the words in with the rail, from its start side, on an open', async () => {
    renderShell(language, true)
    const end = await dragBy(tab(), -toward * (OPEN - FOLDED) * 0.6, { release: false })
    await waitFor(() => {
      const style = getComputedStyle(homeLabel())
      const slide = parseFloat(style.translate)
      expect(Number(style.opacity)).toBeGreaterThan(0)
      expect(Number(style.opacity)).toBeLessThan(1)
      expect(Math.sign(slide)).toBe(toward)
      expect(Math.abs(slide)).toBeLessThanOrEqual(4)
    })
    await mouse.up(end)
    await userEvent.click(tab())
    await settled(FOLDED)
    await userEvent.click(tab())
    expect(moving()).toBe('opening')
    await settled(OPEN)
    const style = getComputedStyle(homeLabel())
    expect([style.opacity, style.filter]).toEqual(['1', 'none'])
  })

  it('keeps the next session room in step with its card when the window gets short mid-fold', async () => {
    renderShell(language)
    const slot = () => document.querySelector<HTMLElement>(`.${styles.nextSlot}`)!
    const card = () => slot().querySelector<HTMLElement>('[data-sidebar-next]')!
    const share = () => Number(shell().style.getPropertyValue('--rail-fold')) / 0.75
    const expectRoomForCard = () =>
      waitFor(() =>
        expect(parseFloat(getComputedStyle(slot()).height)).toBeCloseTo(
          (1 - share()) * card().offsetHeight,
          0,
        ),
      )
    const tall = card().offsetHeight
    const start = centerOf(tab())
    const end = await dragBy(tab(), toward * (OPEN - FOLDED) * 0.4, { release: false })
    await expectRoomForCard()
    await page.viewport(1200, 420)
    await waitFor(() => expect(card().offsetHeight).toBeLessThan(tall / 2))
    await expectRoomForCard()
    const back = { x: (start.x + end.x) / 2, y: end.y }
    await mouse.move(back, Date.now() + 400)
    await expectRoomForCard()
    await mouse.up(back, Date.now() + 700)
  })

  it('gives the next session room when its card shows, or is replaced, mid-fold', async () => {
    renderShell(language, false, <LateCard />)
    const slot = () => document.querySelector<HTMLElement>(`.${styles.nextSlot}`)!
    const card = () => slot().querySelector<HTMLElement>('[data-sidebar-next]')!
    const share = () => Number(shell().style.getPropertyValue('--rail-fold')) / 0.75
    const expectRoomForCard = () =>
      waitFor(() =>
        expect(parseFloat(getComputedStyle(slot()).height)).toBeCloseTo(
          (1 - share()) * card().offsetHeight,
          0,
        ),
      )
    const start = centerOf(tab())
    const end = await dragBy(tab(), toward * (OPEN - FOLDED) * 0.4, { release: false })
    expect(slot().checkVisibility()).toBe(false)
    act(() => setCard(NEXT_CARD))
    await expectRoomForCard()
    const small = card().offsetHeight
    act(() => setCard(<NextCardTall key="tall" />))
    await waitFor(() => expect(card().offsetHeight).toBeGreaterThan(small))
    await expectRoomForCard()
    const back = { x: (start.x + end.x) / 2, y: end.y }
    await mouse.move(back, Date.now() + 400)
    await expectRoomForCard()
    await mouse.up(back, Date.now() + 700)
  })

  it('does not let the list scroll sideways while its rows are cut', async () => {
    renderShell(language)
    await userEvent.click(tab())
    await reaches(() => railWidth() < 180 && moving() === 'closing')
    const viewport = homeRow().closest<HTMLElement>('ul')!.parentElement!
    expect(viewport.scrollWidth).toBeLessThanOrEqual(viewport.clientWidth + 1)
  })

  it('shows no half-cut words at rest folded', async () => {
    renderShell(language, true)
    expect(homeLabel().getBoundingClientRect().width).toBeLessThanOrEqual(1)
    expect(getComputedStyle(wordmark()).display).toBe('none')
    expect(homeRow()).toHaveAccessibleName(messagesOf[locale].Portal.nav.home)
  })

  it('turns back from where it is on a click in mid-motion, with no jump', async () => {
    renderShell(language)
    await userEvent.click(tab())
    await reaches(() => railWidth() < 190 && moving() === 'closing')
    act(() => tab().click())
    await frame()
    expect(railWidth()).toBeGreaterThan(FOLDED + 5)
    expect(railWidth()).toBeLessThan(OPEN - 5)
    expect(expanded()).toBe('true')
    await settled(OPEN)
  })

  it('never passes the folded width on its way to it, not even after a hard flick', async () => {
    renderShell(language)
    const widths: number[] = []
    await dragBy(tab(), 150 * toward, { flick: true })
    await reaches(() => {
      widths.push(railWidth())
      return moving() === undefined
    })
    expect(Math.min(...widths)).toBeGreaterThanOrEqual(FOLDED - 0.5)
  })

  it('follows the pointer one to one while dragged', async () => {
    renderShell(language)
    const end = await dragBy(tab(), 60 * toward, { release: false })
    expect(railWidth()).toBeCloseTo(OPEN - 60, 0)
    await mouse.up(end)
    await settled(OPEN)
  })

  it('keeps a drag that crosses the narrow width, and settles when it is let go', async () => {
    renderShell(language)
    const end = await dragBy(tab(), 60 * toward, { release: false })
    await page.viewport(800, 700)
    await frame()
    await frame()
    expect(moving()).toBe('drag')
    expect(railWidth()).toBeCloseTo(OPEN - 60, 0)
    await mouse.up(end)
    await settled(OPEN)
    expect(expanded()).toBe('true')
  })

  it('resists past its widest', async () => {
    renderShell(language)
    const end = await dragBy(tab(), -100 * toward, { release: false })
    expect(railWidth()).toBeGreaterThan(OPEN)
    expect(railWidth()).toBeLessThan(OPEN + 44)
    await mouse.up(end)
    await settled(OPEN)
  })

  it.each([
    ['the tab', tab],
    ['the rail edge', edge],
  ])('a drag of %s past the middle folds, and back past it unfolds', async (_name, handle) => {
    renderShell(language)
    await dragBy(handle(), 120 * toward)
    await settled(FOLDED)
    expect(expanded()).toBe('false')
    expect(document.cookie).toContain('portal-folded-7=1')
    await dragBy(handle(), -120 * toward)
    await settled(OPEN)
    expect(expanded()).toBe('true')
    expect(document.cookie).not.toContain('portal-folded-7')
  })

  it('comes to rest when a slow drag lets go exactly on an end', async () => {
    renderShell(language)
    await dragBy(tab(), (OPEN - FOLDED) * toward)
    await settled(FOLDED)
    expect(expanded()).toBe('false')
    await dragBy(tab(), -(OPEN - FOLDED) * toward)
    await settled(OPEN)
    expect(expanded()).toBe('true')
  })

  it('a short slow drag springs back', async () => {
    renderShell(language)
    await dragBy(tab(), 40 * toward)
    await settled(OPEN)
    expect(expanded()).toBe('true')
  })

  it('a short flick decides', async () => {
    renderShell(language)
    await dragBy(tab(), 40 * toward, { flick: true })
    await settled(FOLDED)
    expect(expanded()).toBe('false')
  })

  it('a press on the rail edge with no movement toggles', async () => {
    renderShell(language)
    const point = centerOf(edge())
    await mouse.down({ ...point, y: 40 })
    await mouse.up({ ...point, y: 40 })
    await waitFor(() => expect(expanded()).toBe('false'))
  })

  it('with reduced motion, letting go snaps at once', async () => {
    await emulateMedia({ 'prefers-reduced-motion': 'reduce' })
    renderShell(language)
    await dragBy(tab(), 120 * toward)
    expect(moving()).toBeUndefined()
    expect(railWidth()).toBe(FOLDED)
    expect(radiusOf(cover())).toBe(CIRCLE)
  })

  it('turns the space cover from a square into a circle with the fold', async () => {
    renderShell(language)
    expect(radiusOf(cover())).toBe(SQUARE)
    await userEvent.click(tab())
    await waitFor(() => {
      expect(radiusOf(cover())).toBeGreaterThan(SQUARE)
      expect(radiusOf(cover())).toBeLessThan(CIRCLE)
    })
    await settled(FOLDED)
    expect(radiusOf(cover())).toBe(CIRCLE)
    expect(radiusOf(cover().querySelector('img') ?? cover())).toBe(CIRCLE)
  })

  it('keeps the cover’s corners in step with the dragged edge', async () => {
    renderShell(language)
    const end = await dragBy(tab(), ((OPEN - FOLDED) / 2) * toward, { release: false })
    expect(railWidth()).toBeCloseTo((OPEN + FOLDED) / 2, 0)
    expect(radiusOf(cover())).toBeCloseTo((20 + 16 / 2) / 2 / 2, 0)
    await mouse.up(end)
  })

  it('with reduced motion, a click changes width and corners at once', async () => {
    await emulateMedia({ 'prefers-reduced-motion': 'reduce' })
    renderShell(language)
    await userEvent.click(tab())
    await frame()
    expect(railWidth()).toBe(FOLDED)
    expect(radiusOf(cover())).toBe(CIRCLE)
  })

  it('the fold key waits while the pointer holds the rail', async () => {
    renderShell(language)
    const end = await dragBy(tab(), 60 * toward, { release: false })
    tab().blur()
    await userEvent.keyboard('{Control>}\\{/Control}')
    await frame()
    expect(expanded()).toBe('true')
    expect(moving()).toBe('drag')
    expect(railWidth()).toBeCloseTo(OPEN - 60, 0)
    await mouse.up(end)
    await settled(OPEN)
  })

  it.each([
    ['Enter', '{Enter}'],
    ['Space', ' '],
  ])('%s on the fold button waits while the pointer holds the rail', async (_name, keys) => {
    renderShell(language)
    const end = await dragBy(tab(), 60 * toward, { release: false })
    tab().focus()
    await userEvent.keyboard(keys)
    await frame()
    expect(expanded()).toBe('true')
    expect(moving()).toBe('drag')
    expect(railWidth()).toBeCloseTo(OPEN - 60, 0)
    await mouse.up(end)
    await settled(OPEN)
  })

  it('the fold key still works after a drag', async () => {
    renderShell(language)
    await dragBy(tab(), 120 * toward)
    await settled(FOLDED)
    tab().blur()
    await userEvent.keyboard('{Control>}\\{/Control}')
    await waitFor(() => expect(expanded()).toBe('true'))
  })

  it('a click while the rail still springs back toggles it to its full new width', async () => {
    renderShell(language)
    const rest = centerOf(tab())
    await dragBy(tab(), 20 * toward)
    expect(moving()).toBe('opening')
    const point = { x: rest.x + 12 * toward, y: rest.y }
    await mouse.down(point)
    await mouse.up(point)
    await settled(FOLDED)
    expect(expanded()).toBe('false')
  })

  it('a keyboard press after a drag still toggles', async () => {
    renderShell(language)
    await dragBy(tab(), 120 * toward)
    await settled(FOLDED)
    tab().focus()
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(expanded()).toBe('true'))
  })
})
