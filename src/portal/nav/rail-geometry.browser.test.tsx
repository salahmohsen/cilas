import { cleanup, waitFor } from '@testing-library/react'
import axe from 'axe-core'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'

import '../../components/arc/foundation.css'
import '../../app/(frontend)/skin.css'
import '../theme/tokens.css'
import { UserMenu, type UserMenuUser } from '@/components/arc/user-menu/user-menu'
import { renderWithBrowserNavigation } from '../../../testing/browser-navigation.test-utils'
import { IntlProvider } from '../../../testing/intl.test-utils'
import { emulateMedia } from '../../../testing/media.test-utils'
import { emulatePlatform, resetPlatform } from '../../../testing/platform.test-utils'
import { FoldShell } from './fold-shell'
import { FoldProvider, useFold } from './fold-state'
import { NextSlot } from './next-slot'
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

const EMAIL = 'nour.hassan@cilas.test'
const PERSON: UserMenuUser = { name: 'Nour Hassan', email: EMAIL, fallbackSeed: 'person:3' }
let user = PERSON

function Footer() {
  const { restingFolded } = useFold()
  return (
    <footer className={styles.footer}>
      <NextSlot>
        <a href="#next" className={styles.nextCard} data-sidebar-next>
          Next session
        </a>
      </NextSlot>
      <div className={styles.tools}>
        <div className={styles.account}>
          <UserMenu user={user} sidebar showName={!restingFolded} />
        </div>
      </div>
    </footer>
  )
}

const renderShell = (language: (typeof LANGUAGES)[number], folded: boolean, spaces = SPACES) => {
  document.documentElement.dir = language.dir
  return renderWithBrowserNavigation(
    <IntlProvider locale={language.locale}>
      <FoldProvider folded={folded} accountId={7}>
        <FoldShell>
          <Rail>
            <Sidebar items={ITEMS} spaces={spaces} />
            <Footer />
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
const account = () =>
  document.querySelector<HTMLElement>(`.${styles.account} button[aria-haspopup="menu"]`)!
const face = () => account().firstElementChild!
const card = () => document.querySelector<HTMLElement>('[data-sidebar-next]')!
const pageCard = () => document.querySelector<HTMLElement>(`.${styles.main}`)!
const viewport = () => document.querySelector<HTMLElement>(`.${styles.navViewport}`)!
const shell = () => document.querySelector<HTMLElement>('[data-portal-shell]')!
const heading = () => document.querySelector<HTMLElement>(`.${styles.heading}`)!
const thumb = () =>
  document.querySelector<HTMLElement>(`.${styles.navScroll} [data-axis="y"] > div`)!
const layout = () =>
  [rail(), viewport(), thumb(), heading(), ...navIcons(), ...covers(), account()].flatMap(
    (element) => {
      const box = element.getBoundingClientRect()
      return [box.left, box.top, box.width, box.height]
    },
  )
const frame = () => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)))
const foldAndWatch = async () => {
  const read = () => ({
    moving: shell().dataset.foldMoving !== undefined,
    layout: layout(),
    listBottom: viewport().getBoundingClientRect().bottom,
    cardTop: card().checkVisibility() ? card().getBoundingClientRect().top : null,
    heading: heading().getBoundingClientRect().height,
  })
  const frames = [read()]
  document.querySelector<HTMLElement>('[data-portal-fold]')!.click()
  const until = performance.now() + 5000
  let rested = 0
  while (rested < 5 && performance.now() < until) {
    await frame()
    frames.push(read())
    rested = frames.at(-1)!.moving ? 0 : rested + 1
  }
  return frames
}
const furthest = (a: number[], b: number[]) =>
  Math.max(...a.map((value, index) => Math.abs(value - b[index]!)))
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
  user = PERSON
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
      expect(icon.getBoundingClientRect().width).toBe(16)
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

  it('centres each item in the room between the screen edge and the page card', async () => {
    for (const width of [700, 1024, 1536]) {
      await page.viewport(width, 700)
      renderShell(language, true)
      await waitFor(() => expect(rail().getBoundingClientRect().width).toBeCloseTo(56, 0))
      const box = pageCard().getBoundingClientRect()
      const screen = document.documentElement.clientWidth
      const middle = language.dir === 'rtl' ? (box.right + screen) / 2 : box.left / 2
      for (const item of [...navIcons(), ...covers().slice(0, 3), face()])
        expect(Math.abs(centerX(item) - middle)).toBeLessThanOrEqual(0.5)
      cleanup()
    }
  })

  it('runs the spaces down to the account row, with no room held for the next session', async () => {
    renderShell(language, true)
    await waitFor(() => expect(rail().getBoundingClientRect().width).toBeCloseTo(56, 0))
    expect(card().checkVisibility()).toBe(false)
    const gap = account().getBoundingClientRect().top - viewport().getBoundingClientRect().bottom
    expect(gap).toBeLessThanOrEqual(8.5)
  })

  it('shows the account as a 40 by 44 button that holds the avatar alone', async () => {
    renderShell(language, true)
    await waitFor(() => expect(rail().getBoundingClientRect().width).toBeCloseTo(56, 0))
    const box = account().getBoundingClientRect()
    expect([box.width, box.height]).toEqual([40, 44])
    expect(face().getBoundingClientRect().width).toBe(28)
    expect(account().children).toHaveLength(1)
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
    for (const icon of navIcons()) expect(icon.getBoundingClientRect().width).toBe(16)
  })

  it('starts the page card at the rail edge, with the rows in the middle of the rail', async () => {
    renderShell(language, false)
    await waitFor(() => expect(rail().getBoundingClientRect().width).toBeCloseTo(248, 0))
    const side = rail().getBoundingClientRect()
    const box = pageCard().getBoundingClientRect()
    const rtl = language.dir === 'rtl'
    expect(rtl ? box.right : box.left).toBeCloseTo(rtl ? side.left : side.right, 1)
    const row = document.querySelector(`.${styles.nav} a`)!.getBoundingClientRect()
    expect(row.left - side.left).toBeCloseTo(side.right - row.right, 1)
  })

  it('fills the rail with the account row: avatar, name over email, then the switcher', () => {
    renderShell(language, false)
    const button = account()
    const box = button.getBoundingClientRect()
    expect([box.width, box.height]).toEqual([232, 44])
    expect(getComputedStyle(button).borderTopLeftRadius).toBe('10px')
    expect(button.getAttribute('aria-label')).toContain(`Nour Hassan, ${EMAIL}`)
    expect(face().getBoundingClientRect().width).toBe(28)
    const [name, email] = [...button.children[1]!.children].map((line) =>
      line.getBoundingClientRect(),
    )
    expect(button.children[1]!.textContent).toBe(`Nour Hassan ${EMAIL}`)
    expect(email!.top).toBeGreaterThanOrEqual(name!.bottom - 0.5)
    const switcher = button.querySelector('.lucide-chevrons-up-down')!.getBoundingClientRect()
    const endInset = language.dir === 'rtl' ? switcher.left - box.left : box.right - switcher.right
    expect(endInset).toBeCloseTo(6, 0)
    expect(switcher.width).toBe(14)
  })

  it.each([
    ['open', false, PERSON],
    ['folded', true, PERSON],
    ['open with no person', false, { name: EMAIL, fallbackSeed: 'account:7' }],
    ['open with an Arabic name', false, { ...PERSON, name: 'نور حسن' }],
  ])('names the account row with the text it shows (%s)', async (_state, folded, shown) => {
    user = shown
    renderShell(language, folded)
    const { violations } = await axe.run(account().parentElement!, {
      runOnly: { type: 'rule', values: ['label-content-name-mismatch'] },
    })
    expect(violations.flatMap((violation) => violation.nodes.map((node) => node.html))).toEqual([])
  })

  it('shows an account with no person on one line', () => {
    user = { name: EMAIL, fallbackSeed: 'account:7' }
    renderShell(language, false)
    expect(account().children[1]!.textContent).toBe(EMAIL)
  })
})

describe.each(LANGUAGES)('a fold in motion ($locale)', (language) => {
  beforeEach(async () => {
    await emulateMedia({ 'prefers-reduced-motion': 'no-preference' })
  })

  it.each([
    ['closing', 'a long list', false, SPACES],
    ['closing', 'a short list', false, SPACES.slice(0, 3)],
    ['opening', 'a long list', true, SPACES],
    ['opening', 'a short list', true, SPACES.slice(0, 3)],
  ])('moves nothing when it comes to rest (%s, %s)', async (_way, _list, folded, spaces) => {
    renderShell(language, folded, spaces)
    await frame()
    const frames = await foldAndWatch()
    const rest = frames.findIndex((read, index) => !read.moving && frames[index - 1]?.moving)
    expect(rest).toBeGreaterThan(1)
    const last = frames[rest - 1]!
    // WARNING: the last frame read in motion can be short of the end; the lowest row travels twice as far as the rail.
    const first = frames[rest]!
    const short = 2.5 * Math.abs(first.layout[2]! - last.layout[2]!)
    expect(furthest(first.layout, last.layout)).toBeLessThanOrEqual(1 + short)
    for (const read of frames.slice(rest + 1))
      expect(furthest(read.layout, first.layout)).toBeLessThanOrEqual(0.5)
    const closes = folded ? -1 : 1
    for (const [index, read] of frames.entries())
      if (index > 0)
        expect((frames[index - 1]!.heading - read.heading) * closes).toBeGreaterThanOrEqual(-0.5)
    expect(frames.at(-1)!.heading).toBe(folded ? 22 : 0)
  })

  it.each([
    ['lowers the next session to the bottom while the list takes its room', false, 1],
    ['raises the next session while the list gives its room back', true, -1],
  ])('%s, in one motion', async (_name, folded, down) => {
    renderShell(language, folded)
    await frame()
    const frames = await foldAndWatch()
    const moving = frames.filter((read) => read.moving)
    const seen = moving.filter((read) => read.cardTop !== null)
    for (const [index, read] of seen.entries()) {
      expect(read.listBottom).toBeLessThanOrEqual(read.cardTop! + 0.5)
      if (index > 0)
        expect((read.cardTop! - seen[index - 1]!.cardTop!) * down).toBeGreaterThanOrEqual(-0.5)
    }
    const [open, shut] = folded ? [frames.at(-1)!, frames[0]!] : [frames[0]!, frames.at(-1)!]
    const between = moving.filter(
      (read) => read.listBottom > open.listBottom + 1 && read.listBottom < shut.listBottom - 1,
    )
    expect(between.length).toBeGreaterThan(0)
    expect(moving.at(-1)!.listBottom).toBeCloseTo(frames.at(-1)!.listBottom, 0)
    if (folded) {
      expect(card().checkVisibility()).toBe(true)
      expect(getComputedStyle(card()).transform).toBe('none')
    } else {
      expect(seen.at(-1)!.cardTop).toBeGreaterThanOrEqual(shut.listBottom - 0.5)
      expect(account().getBoundingClientRect().top - shut.listBottom).toBeLessThanOrEqual(8.5)
      expect(card().checkVisibility()).toBe(false)
    }
  })

  it('turns back from the middle of a close, with the next session whole at the end', async () => {
    renderShell(language, false)
    await frame()
    const open = layout()
    const button = document.querySelector<HTMLElement>('[data-portal-fold]')!
    button.click()
    await waitFor(() => expect(rail().getBoundingClientRect().width).toBeLessThan(150), {
      interval: 5,
    })
    button.click()
    await waitFor(() => expect(shell().dataset.foldMoving).toBeUndefined(), { timeout: 5000 })
    await frame()
    expect(furthest(layout(), open)).toBeLessThanOrEqual(1)
    expect(viewport().getBoundingClientRect().bottom).toBeLessThanOrEqual(
      card().getBoundingClientRect().top,
    )
  })

  it('takes the end layout in one frame under reduced motion', async () => {
    await emulateMedia({ 'prefers-reduced-motion': 'reduce' })
    renderShell(language, false)
    await frame()
    const button = document.querySelector<HTMLElement>('[data-portal-fold]')!
    button.click()
    await frame()
    const first = layout()
    for (let read = 0; read < 5; read++) await frame()
    expect(furthest(layout(), first)).toBeLessThanOrEqual(0.5)
    expect(rail().getBoundingClientRect().width).toBeCloseTo(56, 0)
    expect(card().checkVisibility()).toBe(false)
  })
})
