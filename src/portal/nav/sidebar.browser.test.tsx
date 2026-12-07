import { act, cleanup, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { createTranslator } from 'next-intl'
import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'

import '../../components/arc/foundation.css'
import '../../app/(frontend)/skin.css'
import '../theme/tokens.css'
import { unreadCount } from '@/lib/unread-count'
import type { PortalCounts } from '@/portal/one-inbox/inbox-badge'
import { IntlProvider, messagesOf } from '../../../testing/intl.test-utils'
import { mockNetwork } from '../../../testing/msw-browser.test-utils'
import { renderWithBrowserNavigation } from '../../../testing/browser-navigation.test-utils'
import { FoldButton } from './fold-button'
import { FoldProvider } from './fold-state'
import type { PortalNavItem } from './portal-nav'
import { NavCountsProvider } from './nav-counts'
import { Sidebar } from './sidebar'
import { spaceRow } from './space-link.test-utils'
import type { SpaceLink } from './space-links'

const HOME: PortalNavItem = {
  key: 'home',
  labelKey: 'nav.home',
  group: 'top',
  href: '/tower',
  icon: 'home',
  external: false,
}

const INBOX: PortalNavItem = {
  key: 'inbox',
  labelKey: 'nav.inbox',
  group: 'top',
  href: '/tower/inbox',
  icon: 'inbox',
  external: false,
}

const countsOf = (inbox: number | null) =>
  ({
    total: inbox,
    by: {},
    inbox,
    inboxUpdatesUnread: false,
  }) satisfies PortalCounts

const LONG_ARABIC = 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي'.repeat(3).slice(0, 60)
const LONG_ENGLISH = 'Reading photographs as documents of everyday life in Cairo'

let countResponse: () => Promise<Response> = async () => HttpResponse.json(countsOf(null))
let countRequests = 0
mockNetwork(
  http.get('/_next/image', () => new HttpResponse(null, { status: 404 })),
  http.get('/api/portal/counts', () => {
    countRequests++
    return countResponse()
  }),
  http.get('/api/notifications/stream', () => new HttpResponse(null, { status: 204 })),
)

const countOf = (unread: number, locale: 'en' | 'ar') => {
  const t = createTranslator({ locale, messages: messagesOf[locale], namespace: 'Portal.nav' })
  return unreadCount(unread, locale, {
    some: (values) => t('unread', values),
    many: (values) => t('unreadMany', values),
  })
}

const clearCookies = () => {
  for (const pair of document.cookie.split(';')) {
    const name = pair.split('=')[0]!.trim()
    if (name) document.cookie = `${name}=; Path=/; Max-Age=0`
  }
}

const renderSidebar = ({
  folded = false,
  locale = 'en',
  spaces = [spaceRow({ label: 'Other course', unread: 12 })],
  box,
  items = [HOME],
  withCounts = false,
}: {
  folded?: boolean
  locale?: 'en' | 'ar'
  spaces?: SpaceLink[]
  box?: { width: number; height: number }
  items?: PortalNavItem[]
  withCounts?: boolean
} = {}) => {
  const sidebar = <Sidebar items={items} spaces={spaces} />
  return renderWithBrowserNavigation(
    <IntlProvider locale={locale}>
      <FoldProvider folded={folded} accountId={7}>
        <div data-page="spaces">
          <div style={{ position: 'relative', inlineSize: 300, blockSize: 100 }}>
            <FoldButton />
          </div>
          <div style={box && { display: 'flex', inlineSize: box.width, blockSize: box.height }}>
            {withCounts ? <NavCountsProvider>{sidebar}</NavCountsProvider> : sidebar}
          </div>
        </div>
      </FoldProvider>
    </IntlProvider>,
  )
}

afterEach(() => {
  cleanup()
  clearCookies()
  countRequests = 0
  window.history.replaceState(null, '', '/')
  document.documentElement.removeAttribute('dir')
})

const shownName = (row: HTMLElement, name: string) =>
  [...row.querySelectorAll('bdi')].find((el) => el.textContent === name && !el.closest('.sr-only'))!

const nameGeometry = (el: HTMLElement) => {
  let box = el
  while (getComputedStyle(box).textOverflow !== 'ellipsis') box = box.parentElement!
  const text = el.firstChild as Text
  const rectOf = (from: number, to: number) => {
    const range = document.createRange()
    range.setStart(text, from)
    range.setEnd(text, to)
    return range.getBoundingClientRect()
  }
  return {
    box,
    bounds: box.getBoundingClientRect(),
    first: rectOf(0, 1),
    last: rectOf(text.length - 1, text.length),
    whole: rectOf(0, text.length),
  }
}

const inside = (inner: DOMRect, outer: DOMRect) =>
  inner.left >= outer.left - 1 && inner.right <= outer.right + 1

describe('Sidebar', () => {
  it('folded and unfolded rows have the same accessible names', async () => {
    renderSidebar()
    const home = screen.getByRole('link', { name: 'Home' })
    const space = screen.getByRole('link', { name: /^Other course/ })
    const names = [home, space].map((link) => link.textContent)
    expect(space).toHaveAccessibleName('Other course, more than 9 unread posts')
    await userEvent.click(screen.getByRole('button', { name: /^(Collapse|Expand) sidebar$/ }))
    expect(screen.getByRole('button', { name: /^(Collapse|Expand) sidebar$/ })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    const folded = [
      screen.getByRole('link', { name: 'Home' }),
      screen.getByRole('link', { name: 'Other course, more than 9 unread posts' }),
    ]
    expect(folded.every((link) => link.isConnected)).toBe(true)
    expect(folded.map((link) => link.textContent)).toEqual(names)
  })

  it('a focused or hovered folded row shows its label in a tooltip', async () => {
    renderSidebar({ folded: true })
    const space = screen.getByRole('link', { name: /^Other course/ })
    space.focus()
    await waitFor(() =>
      expect(screen.getByRole('tooltip', { hidden: true })).toHaveTextContent('Other course'),
    )
    expect(space).not.toHaveAttribute('aria-describedby')
    space.blur()
    await waitFor(() => expect(screen.queryByRole('tooltip', { hidden: true })).toBeNull())
    await userEvent.hover(screen.getByRole('link', { name: 'Home' }))
    await waitFor(() =>
      expect(screen.getByRole('tooltip', { hidden: true })).toHaveTextContent('Home'),
    )
  })

  for (const width of [320, 720])
    for (const folded of [false, true])
      for (const locale of ['en', 'ar'] as const)
        it(`40 rows with 120 unread fit at ${width}px (${folded ? 'folded' : 'unfolded'}, ${locale})`, async () => {
          await page.viewport(width, 800)
          if (locale === 'ar') document.documentElement.setAttribute('dir', 'rtl')
          const spaces = Array.from({ length: 40 }, (_, i) =>
            spaceRow({
              label: i === 0 ? (locale === 'ar' ? LONG_ARABIC : 'Other course') : `Space ${i}`,
              unread: i === 0 ? 120 : i % 3,
            }),
          )
          renderSidebar({ folded, locale, spaces, box: { width, height: 600 } })
          const list = screen.getByRole('region', { name: messagesOf[locale].Portal.nav.scroll })
          expect(list.scrollHeight).toBeGreaterThan(list.clientHeight)
          expect(list.scrollWidth).toBeLessThanOrEqual(list.clientWidth)
          const { shown, spoken } = countOf(120, locale)
          const first = screen.getAllByRole('link')[1]!
          expect(first).toHaveTextContent(shown)
          const circle = [...first.querySelectorAll('[aria-hidden="true"]')].find(
            (el) => el.textContent === shown,
          )!
          expect(getComputedStyle(circle.firstElementChild!).direction).toBe('ltr')
          expect(first).toHaveAccessibleName(new RegExp(`${spoken}$`))
        })
})

describe('Sidebar rows', () => {
  it.each([
    ['ar', LONG_ENGLISH, 0],
    ['ar', LONG_ENGLISH, 3],
    ['en', LONG_ARABIC, 0],
    ['en', LONG_ARABIC, 3],
  ] as const)(
    'a long name in the other script is cut at its end, not its start (%s page, %#)',
    async (locale, name, unread) => {
      await page.viewport(1440, 800)
      document.documentElement.setAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
      renderSidebar({
        locale,
        spaces: [spaceRow({ label: name, unread })],
        box: { width: 256, height: 600 },
      })
      const row = screen.getByRole('link', { name: new RegExp(name) })
      const { box, bounds, first, last } = nameGeometry(shownName(row, name))
      expect(box.scrollWidth).toBeGreaterThan(box.clientWidth)
      expect(inside(first, bounds)).toBe(true)
      expect(inside(last, bounds)).toBe(false)
    },
  )

  it.each([
    ['ar', 'Course'],
    ['en', 'مقرر'],
  ] as const)(
    'a short name in the other script sits beside its cover (%s page)',
    async (...args) => {
      const [locale, name] = args
      await page.viewport(1440, 800)
      document.documentElement.setAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
      renderSidebar({
        locale,
        spaces: [spaceRow({ label: name })],
        box: { width: 256, height: 600 },
      })
      const row = screen.getByRole('link', { name })
      const cover = row.querySelector('span')!.getBoundingClientRect()
      const { whole } = nameGeometry(shownName(row, name))
      const gap = locale === 'ar' ? cover.left - whole.right : whole.left - cover.right
      expect(gap).toBeGreaterThanOrEqual(0)
      expect(gap).toBeLessThan(16)
    },
  )

  it('counts of 1 to 9 use the page digits (ar)', () => {
    renderSidebar({ locale: 'ar', spaces: [spaceRow({ label: 'Course', unread: 3 })] })
    const row = screen.getByRole('link', { name: /^Course/ })
    expect(row).toHaveTextContent('٣')
    expect(row).toHaveAccessibleName(`Course${countOf(3, 'ar').spoken}`)
  })

  it('the current item has weight 500 and a bar of at least 3px at its inline start', () => {
    window.history.replaceState(null, '', '/en/tower')
    renderSidebar()
    const home = screen.getByRole('link', { name: 'Home' })
    expect(home).toHaveAttribute('aria-current', 'page')
    expect(getComputedStyle(home).fontWeight).toBe('500')
    expect(
      parseFloat(getComputedStyle(home, '::before').borderInlineStartWidth),
    ).toBeGreaterThanOrEqual(3)
  })

  it('an expanded Arabic row truncates visually and reveals its full name on focus and hover', async () => {
    await page.viewport(1440, 800)
    document.documentElement.setAttribute('dir', 'rtl')
    renderSidebar({
      locale: 'ar',
      spaces: [spaceRow({ label: LONG_ARABIC, unread: 3 })],
      box: { width: 256, height: 600 },
    })
    const row = screen.getByRole('link', { name: new RegExp(LONG_ARABIC) })
    const { box } = nameGeometry(shownName(row, LONG_ARABIC))
    expect(getComputedStyle(box).whiteSpace).toBe('nowrap')
    expect(box.scrollWidth).toBeGreaterThan(box.clientWidth)
    row.focus()
    await waitFor(() =>
      expect(screen.getByRole('tooltip', { hidden: true })).toHaveTextContent(LONG_ARABIC),
    )
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('tooltip', { hidden: true })).toBeNull())
    expect(row).toHaveFocus()
    await userEvent.hover(row)
    await waitFor(() =>
      expect(screen.getByRole('tooltip', { hidden: true })).toHaveTextContent(LONG_ARABIC),
    )
  })

  describe.each([
    { locale: 'en', dir: 'ltr', short: 'Studio', long: LONG_ENGLISH.repeat(2) },
    { locale: 'ar', dir: 'rtl', short: 'ورشة', long: LONG_ARABIC },
  ] as const)('row tooltips ($locale)', ({ locale, dir, short, long }) => {
    const tooltip = () => screen.queryByRole('tooltip', { hidden: true })
    const linkOf = (name: string) => screen.getByRole('link', { name })
    const render = async (label: string, folded = false) => {
      await page.viewport(1440, 800)
      document.documentElement.setAttribute('dir', dir)
      renderSidebar({
        locale,
        folded,
        spaces: [spaceRow({ label })],
        box: { width: 256, height: 600 },
      })
    }
    const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve))

    it('gives a name that shows whole no tooltip', async () => {
      await render(short)
      for (const name of [short, messagesOf[locale].Portal.nav.home]) {
        linkOf(name).focus()
        await nextFrame()
        expect(tooltip()).toBeNull()
      }
    })

    it('gives a cut-off name a tooltip that does not describe the row', async () => {
      await render(long)
      linkOf(long).focus()
      await waitFor(() => expect(tooltip()).toHaveTextContent(long))
      expect(linkOf(long)).not.toHaveAttribute('aria-describedby')
      expect(tooltip()).toHaveAttribute('aria-hidden', 'true')
    })

    it('names every folded row in a tooltip', async () => {
      await render(short, true)
      linkOf(short).focus()
      await waitFor(() => expect(tooltip()).toHaveTextContent(short))
    })

    it('measures again after a fold', async () => {
      await render(short)
      const row = linkOf(short)
      row.focus()
      await nextFrame()
      expect(tooltip()).toBeNull()
      row.blur()
      await userEvent.click(
        screen.getByRole('button', { name: messagesOf[locale].Portal.fold.fold }),
      )
      await waitFor(() => expect(row.closest('[data-folded]')).not.toBeNull())
      row.focus()
      await waitFor(() => expect(tooltip()).toHaveTextContent(short))
      expect(row.isConnected).toBe(true)
    })
  })

  it('a cover that fails to load leaves the empty slot', async () => {
    renderSidebar({ spaces: [spaceRow({ label: 'Broken cover', cover: '/missing-cover.png' })] })
    const row = screen.getByRole('link', { name: /^Broken cover/ })
    await waitFor(() => expect(row.querySelector('img')).toBeNull())
  })
})

describe('Sidebar scroll region', () => {
  it.each([0, 200])(
    'a focused row keeps clear of the region edge, at the end and back at the start (toast stack %ipx)',
    async (toast) => {
      await page.viewport(1440, 800)
      document.documentElement.style.setProperty('--toast-stack-height', `${toast}px`)
      const spaces = Array.from({ length: 12 }, (_, i) => spaceRow({ label: `Space ${i + 1}` }))
      renderSidebar({ spaces, box: { width: 256, height: 180 } })
      const region = screen.getByRole('region', { name: 'Pages and spaces' })
      const rows = [...region.querySelectorAll('a')]
      const gap = (edge: 'start' | 'end') => {
        const row = document.activeElement!.getBoundingClientRect()
        const box = region.getBoundingClientRect()
        return edge === 'end' ? box.bottom - row.bottom : row.top - box.top
      }
      rows[0]!.focus()
      for (let i = 1; i < rows.length; i++) await userEvent.keyboard('{Tab}')
      expect(document.activeElement).toBe(rows.at(-1))
      await waitFor(() => expect(gap('end')).toBeGreaterThanOrEqual(7))
      for (let i = 1; i < rows.length; i++) await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
      expect(document.activeElement).toBe(rows[0])
      await waitFor(() => expect(gap('start')).toBeGreaterThanOrEqual(0))
      document.documentElement.style.removeProperty('--toast-stack-height')
    },
  )

  it('after keyboard scrolling, Shift+Tab back to the first row scrolls it into view', async () => {
    await page.viewport(1440, 800)
    window.history.replaceState(null, '', '/en/tower')
    const spaces = Array.from({ length: 10 }, (_, i) =>
      spaceRow({ label: `Space ${i + 1}`, cover: '/missing-cover.png', unread: i % 3 }),
    )
    renderSidebar({ spaces, box: { width: 256, height: 236 } })
    const region = screen.getByRole('region', { name: 'Pages and spaces' })
    const rows = [...region.querySelectorAll('a')]
    region.focus()
    await userEvent.keyboard('{ArrowDown}{PageDown}{Tab}')
    expect(document.activeElement).toBe(rows[0])
    for (let i = 1; i < rows.length; i++) await userEvent.keyboard('{Tab}')
    for (let i = 1; i < rows.length; i++) await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
    expect(document.activeElement).toBe(rows[0])
    await waitFor(() =>
      expect(
        rows[0]!.getBoundingClientRect().top - region.getBoundingClientRect().top,
      ).toBeGreaterThanOrEqual(0),
    )
  })
})

describe('Sidebar counts', () => {
  const tasksOf = (count: number, locale: 'en' | 'ar') => {
    const t = createTranslator({ locale, messages: messagesOf[locale], namespace: 'Portal.nav' })
    return unreadCount(count, locale, {
      some: (values) => t('count', values),
      many: (values) => t('countMany', values),
    })
  }
  const settled = (total: number | null) => async () => HttpResponse.json(countsOf(total))
  const named = (name: string | RegExp) => screen.findByRole('link', { name })
  const show = (options: Parameters<typeof renderSidebar>[0], response: typeof countResponse) => {
    countResponse = response
    return renderSidebar({ ...options, withCounts: true })
  }

  it.each([false, true])(
    'a nav item with 3 tasks is named Inbox, 3 tasks (folded %s)',
    async (folded) => {
      show({ items: [HOME, INBOX], spaces: [], folded }, settled(3))
      expect(await named('Inbox, 3 tasks')).toBeTruthy()
      expect(document.querySelector('[data-nav-count]')).toHaveTextContent('3')
    },
  )

  it('12 shows 9+ and reads more than 9', async () => {
    show({ items: [INBOX], spaces: [] }, settled(12))
    expect(await named('Inbox, more than 9 tasks')).toBeTruthy()
    expect(document.querySelector('[data-nav-count]')).toHaveTextContent('9+')
  })

  it.each([0, null])('%s shows no chip', async (total) => {
    show({ items: [INBOX], spaces: [] }, settled(total))
    await expect.poll(() => countRequests).toBe(1)
    expect(await named('Inbox')).toBeTruthy()
    expect(document.querySelector('[data-nav-count]')).toBeNull()
    expect(screen.getByRole('link', { name: 'Inbox' })).toBeTruthy()
  })

  it('Arabic digits in the chip and the name', async () => {
    show({ locale: 'ar', items: [INBOX], spaces: [] }, settled(3))
    const name = `${messagesOf.ar.Portal.nav.inbox}${tasksOf(3, 'ar').spoken}`
    expect(await named(name)).toBeTruthy()
    expect(document.querySelector('[data-nav-count]')).toHaveTextContent('٣')
  })

  it.each([false, true])(
    'reserves the chip box before counts arrive (folded %s)',
    async (folded) => {
      let settle!: (response: Response) => void
      const response = new Promise<Response>((resolve) => (settle = resolve))
      show({ items: [INBOX], spaces: [], folded }, () => response)
      const link = await named('Inbox')
      expect(link.querySelector('[data-nav-count]')).toBeNull()
      const before = [...link.children].map((child) => child.getBoundingClientRect().toJSON())

      await act(async () => settle(HttpResponse.json(countsOf(12))))
      expect(await named('Inbox, more than 9 tasks')).toBe(link)
      expect(link.querySelector('[data-nav-count]')).toBeVisible()
      expect([...link.children].map((child) => child.getBoundingClientRect().toJSON())).toEqual(
        before,
      )
    },
  )

  it('keeps the last count visible while a refresh is pending', async () => {
    show({ items: [INBOX], spaces: [] }, settled(3))
    expect(await named('Inbox, 3 tasks')).toBeTruthy()

    let settle!: (response: Response) => void
    const response = new Promise<Response>((resolve) => (settle = resolve))
    countResponse = () => response
    window.dispatchEvent(new Event('focus'))
    await expect.poll(() => countRequests).toBe(2)
    expect(screen.getByRole('link', { name: 'Inbox, 3 tasks' })).toBeTruthy()

    await act(async () => settle(HttpResponse.json(countsOf(4))))
    expect(await named('Inbox, 4 tasks')).toBeTruthy()
  })
})
