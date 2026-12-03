import { cleanup, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'

import '../../components/arc/foundation.css'
import '../theme/tokens.css'
import { UserMenu } from '@/components/arc/user-menu/user-menu'
import { renderWithBrowserNavigation } from '../../../testing/browser-navigation.test-utils'
import { IntlProvider } from '../../../testing/intl.test-utils'
import { emulateMedia } from '../../../testing/media.test-utils'
import { emulatePlatform, resetPlatform } from '../../../testing/platform.test-utils'
import { LiveRegion } from '../feedback/announce'
import { FoldShell } from './fold-shell'
import { FoldProvider, useFold } from './fold-state'
import type { PortalNavItem } from './portal-nav'
import { Rail } from './rail'
import styles from './shell.module.css'
import { Sidebar } from './sidebar'
import { spaceRow } from './space-link.test-utils'

const nav = (key: 'home' | 'inbox' | 'calendar', icon: PortalNavItem['icon']) =>
  ({
    key,
    labelKey: `nav.${key}`,
    group: 'top',
    href: `/tower/${key}`,
    icon,
    external: false,
  }) satisfies PortalNavItem

const ITEMS = [nav('home', 'home'), nav('inbox', 'inbox'), nav('calendar', 'calendar')]
const SPACES = Array.from({ length: 30 }, (_, index) =>
  spaceRow({ id: index + 1, unread: index === 0 ? 3 : 0 }),
)

const LANGUAGES = [
  { locale: 'en', dir: 'ltr' },
  { locale: 'ar', dir: 'rtl' },
] as const

function Account() {
  const { restingFolded } = useFold()
  return (
    <footer className={styles.footer}>
      <div className={styles.tools}>
        <div className={styles.account}>
          <UserMenu user={{ name: 'Nour Hassan' }} showName={!restingFolded} />
        </div>
      </div>
    </footer>
  )
}

const renderShell = (language: (typeof LANGUAGES)[number], folded: boolean) => {
  document.documentElement.dir = language.dir
  return renderWithBrowserNavigation(
    <IntlProvider locale={language.locale}>
      <LiveRegion />
      <FoldProvider folded={folded} accountId={7}>
        <FoldShell>
          <Rail brand={<span />}>
            <Sidebar items={ITEMS} spaces={SPACES} />
            <Account />
          </Rail>
          <main className={styles.main}>
            <h1>Home</h1>
          </main>
        </FoldShell>
      </FoldProvider>
    </IntlProvider>,
  )
}

const rail = () => document.querySelector<HTMLElement>('[data-portal-rail]')!
const covers = () => Array.from(document.querySelectorAll<HTMLElement>(`.${styles.cover}`))
const navIcons = () => Array.from(document.querySelectorAll<SVGElement>(`.${styles.icon} svg`))
const face = () =>
  document.querySelector<HTMLElement>(`.${styles.account} button[aria-haspopup="menu"] > span`)!
const viewport = () => document.querySelector<HTMLElement>(`.${styles.navViewport}`)!
const centerX = (element: Element) => {
  const box = element.getBoundingClientRect()
  return box.left + box.width / 2
}

beforeEach(async () => {
  await emulatePlatform('Linux')
  await emulateMedia({ 'prefers-reduced-motion': 'reduce' })
  await page.viewport(1440, 700)
})

afterEach(async () => {
  cleanup()
  window.history.pushState(null, '', '/')
  document.documentElement.removeAttribute('dir')
  await resetPlatform()
})

describe.each(LANGUAGES)('the folded rail ($locale)', (language) => {
  it('puts every item on the rail centre line, and the space avatars at 36px, clear of each other', async () => {
    renderShell(language, true)
    await waitFor(() => expect(rail().getBoundingClientRect().width).toBeCloseTo(56, 0))
    expect(viewport().scrollHeight).toBeGreaterThan(viewport().clientHeight)
    const middle = centerX(rail())
    expect(navIcons()).toHaveLength(ITEMS.length)
    for (const icon of navIcons()) {
      expect(Math.abs(centerX(icon) - middle)).toBeLessThanOrEqual(0.5)
      expect(icon.getBoundingClientRect().width).toBe(18)
    }
    for (const cover of covers()) {
      expect(Math.abs(centerX(cover) - middle)).toBeLessThanOrEqual(0.5)
      expect(cover.getBoundingClientRect().width).toBeCloseTo(36, 1)
    }
    const [first, second] = covers()
    const gap = second!.getBoundingClientRect().top - first!.getBoundingClientRect().bottom
    expect(gap).toBeCloseTo(10, 0)
    expect(Math.abs(centerX(face()) - middle)).toBeLessThanOrEqual(0.5)
  })

  it.each([
    ['at the usual contrast', 'no-preference', 3],
    ['under more contrast', 'more', 4],
  ])('keeps the current-page bar off the space cover %s', async (_, contrast, width) => {
    await emulateMedia({ 'prefers-reduced-motion': 'reduce', 'prefers-contrast': contrast })
    window.history.pushState(null, '', SPACES[0]!.href)
    renderShell(language, true)
    await waitFor(() => expect(rail().getBoundingClientRect().width).toBeCloseTo(56, 0))
    const row = document.querySelector<HTMLElement>(`.${styles.spaces} [aria-current="page"]`)!
    const bar = getComputedStyle(row, '::before')
    const rtl = language.dir === 'rtl'
    expect(parseFloat(bar.borderInlineStartWidth)).toBe(width)
    const box = row.getBoundingClientRect()
    const cover = row.querySelector(`.${styles.cover}`)!.getBoundingClientRect()
    const coverStart = rtl ? box.right - cover.right : cover.left - box.left
    const barEnd = parseFloat(rtl ? bar.right : bar.left) + width
    expect(barEnd).toBeLessThanOrEqual(coverStart)
  })

  it('marks the unread spaces with a 14px badge on the cover rim', async () => {
    renderShell(language, true)
    await waitFor(() => expect(rail().getBoundingClientRect().width).toBeCloseTo(56, 0))
    const badge = document.querySelector<HTMLElement>(`.${styles.count}`)!
    const circle = badge.closest('a')!.querySelector(`.${styles.cover}`)!.getBoundingClientRect()
    const box = badge.getBoundingClientRect()
    expect(box.height).toBeCloseTo(14, 0)
    expect(box.top).toBeLessThan(circle.top + circle.height / 4)
    const rtl = language.dir === 'rtl'
    expect(Math.abs(rtl ? box.left - circle.left : box.right - circle.right)).toBeLessThanOrEqual(2)
    expect(Math.abs(centerX(badge) - centerX(rail()))).toBeGreaterThan(8)
  })

  it('ends the scrollbar on the rail end edge, and takes no width from the rows', async () => {
    renderShell(language, true)
    await waitFor(() => expect(rail().getBoundingClientRect().width).toBeCloseTo(56, 0))
    const track = document.querySelector<HTMLElement>(`.${styles.navScroll} [data-axis="y"]`)!
    const box = track.getBoundingClientRect()
    const side = rail().getBoundingClientRect()
    const rtl = language.dir === 'rtl'
    expect(Math.abs(rtl ? box.left - side.left : box.right - side.right)).toBeLessThanOrEqual(0.5)
    const pill = getComputedStyle(track.firstElementChild!, '::after')
    expect(rtl ? pill.left : pill.right).toBe('0px')
    expect(viewport().clientWidth).toBe(viewport().offsetWidth)
  })

  it('keeps the focus ring of the first and the last row inside the scroller', async () => {
    renderShell(language, true)
    await waitFor(() => expect(rail().getBoundingClientRect().width).toBeCloseTo(56, 0))
    const rows = Array.from(document.querySelectorAll<HTMLElement>(`.${styles.nav} a`))
    for (const row of [rows[0]!, rows.at(-1)!]) {
      row.focus({ focusVisible: true } as FocusOptions)
      expect(row.matches(':focus-visible')).toBe(true)
      await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)))
      const style = getComputedStyle(row)
      const grow = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
      const ring = row.getBoundingClientRect()
      const clip = viewport().getBoundingClientRect()
      expect(ring.top - grow).toBeGreaterThanOrEqual(clip.top - 0.5)
      expect(ring.bottom + grow).toBeLessThanOrEqual(clip.bottom + 0.5)
      expect(ring.left - grow).toBeGreaterThanOrEqual(clip.left - 0.5)
      expect(ring.right + grow).toBeLessThanOrEqual(clip.right + 0.5)
    }
  })
})

describe.each(LANGUAGES)('the open sidebar ($locale)', (language) => {
  it('keeps the space avatars at 20px', async () => {
    renderShell(language, false)
    await waitFor(() => expect(rail().getBoundingClientRect().width).toBeCloseTo(248, 0))
    for (const cover of covers()) expect(cover.getBoundingClientRect().width).toBe(20)
    for (const icon of navIcons()) expect(icon.getBoundingClientRect().width).toBe(18)
  })
})
