import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import axe from 'axe-core'
import type { CSSProperties, ReactNode } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'

import '../../components/arc/foundation.css'
import '../../app/(frontend)/styles.css'
import bar from '../nav/bottom-bar.module.css'
import '../nav/shell-root.css'
import shell from '../nav/shell.module.css'
import { emulateMedia } from '../../../testing/media.test-utils'
import { renderWithIntl } from '../../../testing/intl.test-utils'
import { ChangeParts } from './change-parts'
import { renderInbox, stream } from './one-inbox.test-utils'
import type { InboxData } from './types'

afterEach(() => {
  cleanup()
  window.localStorage.clear()
  document.documentElement.removeAttribute('data-theme')
  document.documentElement.removeAttribute('dir')
})

const LONG_UNDO_MS = 120_000

const ROOMS = {
  docked: { window: 1440, room: 1168 },
  split: { window: 1024, room: 752 },
  single: { window: 390, room: 390 },
} as const

const show = async (
  layout: keyof typeof ROOMS,
  options: Parameters<typeof renderInbox>[0] = {},
) => {
  const { window: width, room } = ROOMS[layout]
  await page.viewport(width, 800)
  document.documentElement.dir = options?.locale === 'ar' ? 'rtl' : 'ltr'
  const view = await renderInbox({ ...options, width: room })
  await waitFor(() => expect(layoutOf()).toBe(layout))
  return view
}

const surface = () => document.querySelector<HTMLElement>('[data-portal-bleed]')!
const layoutOf = () =>
  getComputedStyle(surface().querySelector<HTMLElement>('[data-pane]:not([data-portal-bleed])')!)
    .getPropertyValue('--one-inbox-layout')
    .trim()
const list = () => screen.getByRole('listbox')
const option = (name: RegExp) => within(list()).getByRole('option', { name })
const selected = () => within(list()).getByRole('option', { selected: true })
const heading = () => screen.getByRole('heading', { level: 2 })
const WALKING = /Walking through History/
const TRANSLATION = /Translation as Education/
const composer = () => screen.getByRole('textbox', { name: /^Message to / })
const statusButton = () => screen.getByRole('button', { name: /, open details$/ })
const box = (element: Element) => element.getBoundingClientRect()
const ancestors = (element: Element) => {
  const found: Element[] = []
  for (let up = element.parentElement; up; up = up.parentElement) found.push(up)
  return found
}
const column = (name: string) => screen.getByRole('region', { name })
const overlay = () => screen.queryByRole('dialog', { name: 'Details' })
const waiting = () => screen.queryByRole('button', { name: /^Undo/ })
const closed = (dialog: () => HTMLElement | null) =>
  waitFor(() => expect(dialog()).toBeNull(), { timeout: 15_000 })
const openOverlay = async () => {
  await userEvent.click(statusButton())
  return screen.findByRole('dialog', { name: 'Details' }, { timeout: 15_000 })
}

describe('the layout follows the room of the Inbox', () => {
  it('with 960 px or more shows the list, the thread and Details side by side', async () => {
    await show('docked')
    const details = screen.getByRole('complementary', { name: 'Details' })
    const [first, second, third] = [column('Inbox items'), column('Open item'), details].map(box)
    expect(first!.right).toBeLessThanOrEqual(second!.left + 1)
    expect(second!.right).toBeLessThanOrEqual(third!.left + 1)
    expect(screen.queryByRole('button', { name: /, open details$/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Hide details' })).toBeVisible()
  })

  it('with 720 to 959 px keeps the list and the thread, and Details opens as a drawer', async () => {
    await show('split')
    expect(screen.queryByRole('complementary', { name: 'Details' })).toBeNull()
    expect(box(column('Inbox items')).right).toBeLessThanOrEqual(box(column('Open item')).left + 1)
    const drawer = await openOverlay()
    await waitFor(() =>
      expect(within(drawer).getByRole('button', { name: 'Approve and publish' })).toBeVisible(),
    )
    await waitFor(() => expect(box(drawer).right).toBeGreaterThanOrEqual(1023))
    expect(box(drawer).width).toBeLessThan(400)
  })

  it('under 720 px shows one pane at a time, and Details opens as a bottom sheet', async () => {
    await show('single')
    expect(screen.queryByRole('textbox')).toBeNull()
    await userEvent.click(option(WALKING))
    await waitFor(() => expect(heading()).toHaveFocus())
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(composer()).toBeVisible()
    const sheet = await openOverlay()
    await waitFor(() => expect(box(sheet).top).toBeGreaterThan(80))
    expect(box(sheet).width).toBe(390)
    await userEvent.keyboard('{Escape}')
    await closed(overlay)
    await userEvent.click(screen.getByRole('button', { name: 'Back to the list' }))
    await waitFor(() => expect(selected()).toHaveFocus())
    expect(selected()).toHaveAccessibleName(WALKING)
  })

  it.each(['docked', 'split', 'single'] as const)(
    'has no sideways scroll in the %s layout',
    async (layout) => {
      await show(layout)
      await userEvent.click(option(WALKING))
      await waitFor(() => expect(heading()).toHaveTextContent('Walking through History'))
      const frames = [surface(), ...surface().querySelectorAll<HTMLElement>('section, aside, form')]
      const tooWide = frames
        .filter((frame) => frame.clientWidth > 0 && frame.scrollWidth > frame.clientWidth)
        .map((frame) => {
          const edge = frame.getBoundingClientRect().right
          const past = [...frame.querySelectorAll<HTMLElement>('*')]
            .filter((child) => child.getBoundingClientRect().right > edge + 1)
            .map((child) => `${child.tagName}.${child.className}`)
          return `${frame.tagName}.${frame.className} +${frame.scrollWidth - frame.clientWidth}: ${past.slice(0, 4).join(', ')}`
        })
      expect(tooWide).toEqual([])
    },
  )

  it('opens a thread at the New line, else at its newest event', async () => {
    await show('docked')
    await userEvent.click(option(WALKING))
    const line = await screen.findByText('New', { selector: 'li' })
    const scroller = line.closest('ol')!.parentElement!
    await waitFor(() => {
      expect(box(line).top).toBeGreaterThanOrEqual(box(scroller).top)
      expect(box(line).top).toBeLessThan(box(scroller).top + 48)
    })
    await userEvent.click(option(/Voltaire and the pigeons/))
    await waitFor(() => expect(heading()).toHaveTextContent('Voltaire'))
    const newest = screen.getByRole('list', { name: 'Conversation' }).lastElementChild!
    const thread = newest.closest('ol')!.parentElement!
    expect(box(newest).bottom).toBeLessThanOrEqual(box(thread).bottom + 1)
  })

  it('has one slim row of buttons of the same height above the title on one pane', async () => {
    await show('single')
    await userEvent.click(option(TRANSLATION))
    await waitFor(() => expect(heading()).toHaveFocus())
    const toolbar = [
      screen.getByRole('button', { name: 'Back to the list' }),
      screen.getByRole('group', { name: 'Open this item' }),
      statusButton(),
    ]
    const heights = toolbar.map((part) => Math.round(box(part).height))
    expect(new Set(heights).size).toBe(1)
    expect(heights[0]).toBeGreaterThanOrEqual(32)
    expect(Math.max(...toolbar.map((part) => box(part).bottom))).toBeLessThan(box(heading()).top)
    expect(box(toolbar[0]!).left).toBeLessThan(box(toolbar[1]!).left)
    expect(box(toolbar[1]!).right).toBeLessThanOrEqual(box(toolbar[2]!).left)
    const [back, edit] = toolbar
    expect(getComputedStyle(back!).borderRadius).toBe(getComputedStyle(edit!).borderRadius)
  })

  it('writes Edit as a link to a new tab, with its word where there is room', async () => {
    await show('docked')
    await userEvent.click(option(TRANSLATION))
    await waitFor(() => expect(heading()).toHaveTextContent('Translation as Education'))
    const link = screen.getByRole('link', { name: 'Edit (opens in a new tab)' })
    expect(link).toHaveTextContent('Edit')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener')
    expect(box(link).width).toBeGreaterThan(box(link).height)
  })
})

describe('the Details button', () => {
  const toggle = () => screen.getByRole('button', { name: /^(Hide|Show) details$/ })
  const details = () => document.getElementById(toggle().getAttribute('aria-controls')!)!

  it('at 1440 hides and shows the column, and the page makes use of the room', async () => {
    window.localStorage.removeItem('portal.inbox.details-column')
    await show('docked')
    expect(toggle()).toHaveAttribute('aria-expanded', 'true')
    const narrow = box(column('Open item')).width
    await userEvent.click(toggle())
    await waitFor(() => expect(toggle()).toHaveAttribute('aria-expanded', 'false'))
    await waitFor(() => expect(details()).not.toBeVisible())
    await waitFor(() => expect(box(details()).width).toBe(0))
    expect(details()).toHaveAttribute('inert')
    expect(box(column('Open item')).width).toBeGreaterThan(narrow)
    await userEvent.click(toggle())
    await waitFor(() => expect(toggle()).toHaveAttribute('aria-expanded', 'true'))
    await waitFor(() => expect(details()).toBeVisible())
    await waitFor(() => expect(box(column('Open item')).width).toBeCloseTo(narrow, 0))
  })

  it('at 1440 the I key does the same', async () => {
    window.localStorage.removeItem('portal.inbox.details-column')
    await show('docked')
    await userEvent.click(option(WALKING))
    await waitFor(() => expect(heading()).toHaveFocus())
    await userEvent.keyboard('i')
    await waitFor(() => expect(details()).not.toBeVisible())
    await userEvent.keyboard('i')
    await waitFor(() => expect(details()).toBeVisible())
  })

  it('at 390 opens the sheet, and focus comes back to the button on close', async () => {
    await show('single')
    await userEvent.click(option(WALKING))
    await waitFor(() => expect(heading()).toHaveFocus())
    expect(statusButton()).toHaveAttribute('aria-haspopup', 'dialog')
    const sheet = await openOverlay()
    expect(sheet).toBeVisible()
    await userEvent.keyboard('{Escape}')
    await closed(overlay)
    await waitFor(() => expect(statusButton()).toHaveFocus())
  })

  it('at 390 the I key opens the sheet', async () => {
    await show('single')
    await userEvent.click(option(WALKING))
    await waitFor(() => expect(heading()).toHaveFocus())
    await userEvent.keyboard('i')
    expect(
      await screen.findByRole('dialog', { name: 'Details' }, { timeout: 15_000 }),
    ).toBeVisible()
  })
})

describe('the list row', () => {
  const lines = (name: RegExp) => {
    const entry = option(name)
    const tile = entry.querySelector('[aria-hidden="true"]')!
    const parts = [...entry.querySelector('[data-nature]')!.children].filter(
      (part) => part !== tile,
    )
    return { entry, tile: box(tile), tops: parts.map((part) => Math.round(box(part).top)) }
  }

  it.each(['en', 'ar'] as const)(
    'has a 28 px tile at the start and four short lines (%s)',
    async (locale) => {
      await show('docked', { locale })
      const { entry, tile } = lines(locale === 'en' ? /Materialities of Empire/ : /من يملكُ الخيل/)
      expect([tile.width, tile.height]).toEqual([28, 28])
      const row = box(entry)
      const fromStart = locale === 'en' ? tile.left - row.left : row.right - tile.right
      expect(fromStart).toBeLessThanOrEqual(16)
      expect(row.height).toBeLessThanOrEqual(120)
    },
  )

  it('stacks the owner, the title, the preview and the chip, and two lines for applicants', async () => {
    await show('docked')
    const [who, age, title, preview, foot] = lines(/Materialities of Empire/).tops
    expect(Math.abs(who! - age!)).toBeLessThanOrEqual(3)
    expect(title!).toBeGreaterThan(who!)
    expect(preview!).toBeGreaterThan(title!)
    expect(foot!).toBeGreaterThan(preview!)
    const applicants = lines(/applicants wait for a decision/)
    expect(box(applicants.entry).height).toBeLessThan(box(lines(/Materialities/).entry).height)
  })
})

describe('the list header', () => {
  const titles = () =>
    within(list())
      .getAllByRole('option')
      .map((entry) => entry.dataset.value ?? '')
  const openSort = async (name: RegExp) => {
    await userEvent.click(screen.getByRole('button', { name }))
    return screen.findByRole('menu', {}, { timeout: 15_000 })
  }

  it('sorts from a menu that marks the current sort', async () => {
    await show('docked')
    const newest = titles()
    const menu = await openSort(/^Newest/)
    expect(
      within(menu)
        .getAllByRole('menuitemradio')
        .map((item) => item.textContent),
    ).toEqual(['Newest', 'Oldest', 'Needs you first'])
    expect(
      within(menu)
        .getAllByRole('menuitemradio', { checked: true })
        .map((item) => item.textContent),
    ).toEqual(['Newest'])
    await userEvent.click(within(menu).getByRole('menuitemradio', { name: 'Oldest' }))
    await waitFor(() => expect(titles()).not.toEqual(newest))
    expect(titles()[0]).not.toBe(newest[0])
    expect(titles().toSorted()).toEqual(newest.toSorted())
    expect(await screen.findByRole('button', { name: /^Oldest/ })).toBeInTheDocument()
  })

  it("filters a type from the chips in the header's one row, between the path and its Keys button (taste T-058)", async () => {
    await show('docked')
    const header = document.querySelector<HTMLElement>('[data-portal-page-header]')!
    const row = box(header)
    const title = box(screen.getByRole('heading', { level: 1, name: 'Inbox' }))
    const types = box(screen.getByRole('group', { name: 'Type' }))
    const keys = box(screen.getByRole('button', { name: 'Keys' }))
    const middle = (part: DOMRect) => part.top + part.height / 2
    expect(row.height).toBeLessThanOrEqual(53)
    expect(Math.abs(middle(title) - middle(keys))).toBeLessThan(2)
    expect(Math.abs(middle(title) - middle(types))).toBeLessThan(2)
    expect(types.left).toBeGreaterThan(title.right)
    expect(types.right).toBeLessThanOrEqual(keys.left)
    expect(title.height).toBeLessThan(30)
    expect(row.right - keys.right).toBeCloseTo(20, 0)
    await userEvent.click(screen.getByRole('button', { name: /^Publication/ }))
    await waitFor(() => expect(titles()).toHaveLength(2))
    expect(screen.getByRole('button', { name: /^Publication/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await userEvent.click(screen.getByRole('button', { name: /^Publication/ }))
    await waitFor(() => expect(titles().length).toBeGreaterThan(2))
  })

  it('lays search and sort on one row, equal in height, corner and border, and the views on the next', async () => {
    await show('docked')
    const field = screen.getByRole('searchbox').parentElement!
    const sortButton = screen.getByRole('button', { name: /^Newest/ })
    const [search, sort] = [field, sortButton].map(box)
    const tabs = box(screen.getByRole('group', { name: 'Views' }))
    const listBox = box(column('Inbox items'))
    expect([search!.height, sort!.height]).toEqual([32, 32])
    expect(search!.top).toBeCloseTo(sort!.top, 0)
    expect(search!.right).toBeLessThanOrEqual(sort!.left + 8)
    const [a, b] = [field, sortButton].map((element) => getComputedStyle(element))
    expect([a!.borderTopWidth, a!.borderTopColor, a!.borderTopLeftRadius]).toEqual([
      b!.borderTopWidth,
      b!.borderTopColor,
      b!.borderTopLeftRadius,
    ])
    expect(b!.borderTopLeftRadius).toBe('2px')
    expect(b!.fontWeight).toBe('400')
    expect(tabs.top).toBeGreaterThan(search!.bottom)
    expect(Math.abs(tabs.left - listBox.left - 16)).toBeLessThanOrEqual(1)
    expect(tabs.right).toBeLessThanOrEqual(listBox.right - 16)
  })

  it('writes the views as quiet words at 500, the held one over a 2 px ink rule (taste T-058, T-067)', async () => {
    await show('docked')
    const bar = screen.getByRole('group', { name: 'Views' })
    expect(getComputedStyle(bar).borderTopWidth).toBe('0px')
    expect(getComputedStyle(bar).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    const ink = getComputedStyle(document.body).color
    const rule = (button: HTMLElement) =>
      [...button.querySelectorAll<HTMLElement>('[aria-hidden="true"]')]
        .map((part) => getComputedStyle(part))
        .find((style) => style.borderBottomWidth === '2px')
    const held = screen.getByRole('button', { name: /^All/ })
    await waitFor(() => expect(rule(held)?.borderBottomColor).toBe(ink))
    for (const one of bar.querySelectorAll('button')) {
      expect(box(one).height).toBe(32)
      expect(getComputedStyle(one).fontWeight).toBe('500')
    }
    await userEvent.click(screen.getByRole('button', { name: /^Unread/ }))
    await waitFor(() =>
      expect(rule(screen.getByRole('button', { name: /^Unread/ }))?.borderBottomColor).toBe(ink),
    )
  })

  it('searches the rows, keeps the tab totals, and Esc clears the field', async () => {
    await show('docked')
    const total = screen.getByRole('button', { name: /^All/ }).textContent
    await userEvent.type(screen.getByRole('searchbox'), 'goessinger')
    await waitFor(() => expect(titles()).toHaveLength(2))
    expect(screen.getByRole('button', { name: /^All/ }).textContent).toBe(total)
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.getByRole('searchbox')).toHaveValue(''))
  })
})

describe('the thread', () => {
  it('writes each entry flat: a 28 px mark, the name with the age at its end, the body in line with the name', async () => {
    await show('docked')
    await userEvent.click(option(/Materialities of Empire/))
    await waitFor(() => expect(heading()).toHaveTextContent('Materialities'))
    const entry = screen
      .getByRole('list', { name: 'Conversation' })
      .querySelector<HTMLElement>('[data-kind="message"]')!
    const lead = box(entry.firstElementChild!)
    const name = box(entry.querySelector('b')!)
    const body = box(entry.querySelector('p[dir="auto"]')!)
    const age = box(entry.querySelector('time')!)
    expect([lead.width, lead.height]).toEqual([28, 28])
    expect(Math.abs(body.left - name.left)).toBeLessThanOrEqual(1)
    expect(body.left).toBeGreaterThan(lead.right)
    expect(age.right).toBeGreaterThan(body.right - 4)
    expect(getComputedStyle(entry.querySelector('b')!).fontWeight).toBe('500')
    expect(getComputedStyle(entry.querySelector('p[dir="auto"]')!).backgroundColor).toBe(
      'rgba(0, 0, 0, 0)',
    )
  })

  it('has one flat composer under a hairline: no heading, Send inside, Send off until words, and it grows to six lines', async () => {
    await show('docked')
    await userEvent.click(option(/Materialities of Empire/))
    await waitFor(() => expect(heading()).toHaveTextContent('Materialities'))
    const field = composer()
    const card = field.closest('form')!.firstElementChild!
    const send = screen.getByRole('button', { name: 'Send' })
    expect(card).toContainElement(send)
    expect(screen.queryByText(/^Message to /)).toBeNull()
    expect(send).toBeDisabled()
    expect(getComputedStyle(card).borderTopWidth).toBe('1px')
    expect(getComputedStyle(card).borderLeftColor).toBe('rgba(0, 0, 0, 0)')
    expect(getComputedStyle(card).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    const empty = box(field).height
    await userEvent.type(field, 'one')
    expect(send).toBeEnabled()
    await userEvent.type(
      field,
      '{Shift>}{Enter}{Enter}{Enter}{Enter}{Enter}{Enter}{Enter}{Enter}{/Shift}x',
    )
    const grown = box(field).height
    expect(grown).toBeGreaterThan(empty)
    expect(grown).toBeLessThanOrEqual(empty * 5)
    expect(box(card).bottom).toBeLessThanOrEqual(box(surface()).bottom)
  })
})

describe('inside the real portal surface', () => {
  const showInShell = (sidebar?: number) =>
    renderInbox({ frame: (inbox) => shellAround(sidebar, inbox) })
  const shellAround = (sidebar: number | undefined, inbox: ReactNode) => (
    <div className={shell.shell} data-portal-shell data-page="spaces">
      <div className={shell.railSlot} style={{ inlineSize: sidebar }} />
      <main className={shell.main}>
        <div id="main" className={`${shell.content} mx-auto w-full max-w-300`}>
          {inbox}
        </div>
      </main>
      <nav
        className={bar.bar}
        aria-label="Portal bar"
        style={{ '--bar-count': 4 } as CSSProperties}
      >
        <div className={bar.group}>
          <ul className={bar.list} />
        </div>
      </nav>
    </div>
  )
  const main = () => surface().closest('main')!
  const frame = () => main().querySelector<HTMLElement>('#main')!

  it('at 1280 with the sidebar open fills the surface in three columns, with no page scroll', async () => {
    await page.viewport(1280, 800)
    await showInShell(256)
    await waitFor(() => expect(layoutOf()).toBe('docked'))
    expect(getComputedStyle(main()).padding).toBe('0px')
    expect(box(surface()).width).toBe(frame().clientWidth)
    expect(box(surface()).bottom).toBeLessThanOrEqual(800)
    expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(800)
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(1280)
  })

  it('on a wide screen takes the whole width, past the cap of other pages', async () => {
    await page.viewport(1800, 800)
    await showInShell(256)
    await waitFor(() => expect(layoutOf()).toBe('docked'))
    expect(box(surface()).width).toBeGreaterThan(1450)
    expect(box(surface()).width).toBe(frame().clientWidth)
  })

  it('on a phone the list runs under the docked bar, and its last row scrolls clear of it', async () => {
    await page.viewport(390, 700)
    await showInShell()
    await waitFor(() => expect(layoutOf()).toBe('single'))
    const bar = box(screen.getByRole('navigation', { name: 'Portal bar' }))
    expect(bar.bottom).toBe(700)
    expect(bar.top).toBeLessThan(700)
    expect(box(surface()).bottom).toBeGreaterThanOrEqual(699)
    const scroller = [list(), ...ancestors(list())].find((node) =>
      /auto|scroll/.test(getComputedStyle(node).overflowY),
    )!
    const room = Number.parseFloat(getComputedStyle(scroller).paddingBottom)
    expect(room).toBeGreaterThanOrEqual(700 - bar.top)
  })

  it('on a phone an open item takes the whole screen: the bar and its room are gone, the composer card stays in view', async () => {
    await page.viewport(390, 700)
    await showInShell()
    await waitFor(() => expect(layoutOf()).toBe('single'))
    await userEvent.click(option(WALKING))
    await waitFor(() => expect(heading()).toHaveFocus())
    const card = box(composer().closest('form')!.firstElementChild!)
    const field = box(composer())
    expect(getComputedStyle(document.querySelector('[aria-label="Portal bar"]')!).display).toBe(
      'none',
    )
    expect(getComputedStyle(document.documentElement).getPropertyValue('--portal-bar-height')).toBe(
      '0px',
    )
    expect(box(surface()).bottom).toBeGreaterThanOrEqual(699)
    expect(card.bottom).toBeLessThanOrEqual(700)
    expect(card.left).toBe(0)
    expect(card.right).toBe(390)
    expect(field.width).toBeGreaterThan(card.width - 40)
    expect(box(screen.getByRole('button', { name: 'Send' })).bottom).toBeLessThanOrEqual(700)
    expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(700)
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(390)
    expect(box(main()).top).toBe(0)
    expect(box(heading()).top).toBeGreaterThanOrEqual(0)
  })
})

describe('keyboard', () => {
  const enterList = async () => {
    screen.getByRole('button', { name: 'Keys' }).focus()
    for (let presses = 0; presses < 30 && !list().contains(document.activeElement); presses++)
      await userEvent.keyboard('{Tab}')
    expect(list()).toContainElement(document.activeElement as HTMLElement)
  }

  it('Tab goes from the list to the thread, Reply | Note, the message box, then Details, past a Send with no words', async () => {
    await show('docked')
    await userEvent.click(option(WALKING))
    await waitFor(() => expect(heading()).toHaveFocus())
    selected().focus()
    const regions: string[] = []
    for (let presses = 0; presses < 40 && regions.at(-1) !== 'details'; presses++) {
      await userEvent.keyboard('{Tab}')
      const at = document.activeElement!
      const region = at.closest('[role="listbox"]')
        ? 'list'
        : at.closest('aside')
          ? 'details'
          : at.matches('textarea')
            ? 'message box'
            : at.closest('form [role="group"]')
              ? 'note switch'
              : at.closest('form')
                ? 'send'
                : 'thread'
      if (regions.at(-1) !== region) regions.push(region)
    }
    expect(regions).toEqual(['thread', 'note switch', 'message box', 'details'])
  })

  it('J and K move in the list, and the list does not take them as typing', async () => {
    await show('docked')
    await enterList()
    const order = within(list())
      .getAllByRole('option')
      .map((entry) => entry.dataset.value)
    const at = () => order.indexOf(selected().dataset.value)
    const start = at()
    await userEvent.keyboard('j')
    await waitFor(() => expect(at()).toBe(start + 1))
    await waitFor(() => expect(selected()).toHaveFocus())
    await userEvent.keyboard('j')
    await waitFor(() => expect(at()).toBe(start + 2))
    await userEvent.keyboard('k')
    await waitFor(() => expect(at()).toBe(start + 1))
  })

  it('arrows choose a row, Enter goes to its title and Esc comes back', async () => {
    await show('docked')
    await enterList()
    const first = selected()
    await userEvent.keyboard('{ArrowDown}')
    await waitFor(() => expect(selected()).not.toBe(first))
    const second = selected()
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(heading()).toHaveFocus())
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(second).toHaveFocus())
  })

  it('on one pane, a late write of the address does not open the item again after Esc', async () => {
    const view = await show('single')
    await userEvent.click(option(WALKING))
    await waitFor(() => expect(heading()).toHaveFocus())
    const written = new URL(window.location.href).searchParams.get('item')!
    expect(written).not.toBeNull()
    await userEvent.keyboard('{Escape}')
    const row = option(WALKING)
    await waitFor(() => expect(row).toHaveFocus())
    view.lateAddress(written)
    await act(async () => {})
    expect(new URL(window.location.href).searchParams.get('item')).toBeNull()
    expect(surface().dataset.pane).toBe('list')
    expect(row).toHaveFocus()
  })

  it('? opens the keys, and Esc closes them and gives focus back', async () => {
    await show('docked')
    await enterList()
    const row = selected()
    await userEvent.keyboard('?')
    const dialog = await screen.findByRole('dialog', { name: 'Keys' }, { timeout: 15_000 })
    expect(dialog).toContainElement(document.activeElement as HTMLElement)
    await userEvent.keyboard('{Escape}')
    await closed(() => screen.queryByRole('dialog'))
    await waitFor(() => expect(row).toHaveFocus())
  })

  it.each(['split', 'single'] as const)(
    'in the %s layout, I opens Details, Esc closes it and focus returns',
    async (layout) => {
      await show(layout)
      await userEvent.click(option(WALKING))
      await waitFor(() => expect(heading()).toHaveFocus())
      await userEvent.keyboard('i')
      const dialog = await screen.findByRole('dialog', { name: 'Details' }, { timeout: 15_000 })
      await waitFor(() => expect(dialog).toContainElement(document.activeElement as HTMLElement))
      await userEvent.keyboard('{Escape}')
      await closed(overlay)
      await waitFor(() => expect(statusButton()).toHaveFocus())
    },
  )

  it.each(['split', 'single'] as const)(
    'a History row in the %s overlay closes it onto the event',
    async (layout) => {
      await show(layout)
      await userEvent.click(option(WALKING))
      await waitFor(() => expect(heading()).toHaveFocus())
      const dialog = await openOverlay()
      await userEvent.click(within(dialog).getByRole('tab', { name: 'History' }))
      await userEvent.click(await within(dialog).findByRole('button', { name: /sent version 2/ }))
      await closed(overlay)
      await waitFor(() => expect(document.activeElement).toHaveTextContent('sent version 2'))
    },
  )

  it.each(['split', 'single'] as const)(
    'a decision in the %s overlay closes it onto the title, and U undoes it',
    async (layout) => {
      await show(layout, { undoMs: LONG_UNDO_MS })
      await userEvent.click(option(WALKING))
      const dialog = await openOverlay()
      await userEvent.click(within(dialog).getByRole('button', { name: 'Approve and publish' }))
      await closed(overlay)
      await waitFor(() => expect(heading()).toHaveFocus())
      const undo = screen.getByRole('button', { name: 'Undo: Publishing as Community' })
      expect(undo).toBeVisible()
      const announced = screen
        .getAllByRole('status')
        .filter((status) => status.textContent?.startsWith('Publishing as Community'))
      expect(announced).toHaveLength(1)

      const again = await openOverlay()
      await act(async () => {
        await userEvent.click(within(again).getByRole('button', { name: 'Undo' }))
      })
      await waitFor(() =>
        expect(within(again).getByRole('button', { name: 'Approve and publish' })).toHaveFocus(),
      )
      await userEvent.keyboard('{Escape}')
      await closed(overlay)
      expect(waiting()).toBeNull()
    },
  )

  it('U in the thread undoes the waiting decision', async () => {
    await show('split', { undoMs: LONG_UNDO_MS })
    await userEvent.click(option(WALKING))
    const dialog = await openOverlay()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Approve and publish' }))
    await waitFor(() => expect(heading()).toHaveFocus())
    await userEvent.keyboard('u')
    await waitFor(() => expect(waiting()).toBeNull())
  })
})

describe('right to left', () => {
  it('puts the list at the right, Details at the left', async () => {
    await show('docked', { locale: 'ar' })
    const columns = [
      column('عناصر الوارد'),
      column('العنصر المفتوح'),
      screen.getByRole('complementary', { name: 'التفاصيل' }),
    ].map(box)
    expect(columns[0]!.left).toBeGreaterThanOrEqual(columns[1]!.right - 1)
    expect(columns[1]!.left).toBeGreaterThanOrEqual(columns[2]!.right - 1)
  })

  it('opens the drawer from the left', async () => {
    await show('split', { locale: 'ar' })
    await userEvent.click(screen.getByRole('button', { name: /، افتح التفاصيل$/ }))
    const drawer = await screen.findByRole('dialog', { name: 'التفاصيل' }, { timeout: 15_000 })
    await waitFor(() => expect(box(drawer).left).toBeLessThanOrEqual(1))
  })

  it('keeps each paragraph in its own direction in the English UI', async () => {
    await show('docked')
    await userEvent.click(option(/من يملكُ الخيل/))
    await waitFor(() => expect(heading()).toHaveTextContent('من يملكُ الخيل؟'))
    const paragraph = document.querySelector<HTMLElement>('p[lang="ar"]')!
    expect(getComputedStyle(paragraph).direction).toBe('rtl')
    expect(getComputedStyle(paragraph).textAlign).toBe('start')
  })
})

describe('reduced motion', () => {
  it('stops the undo ring and the disclosure turn', async () => {
    await emulateMedia({ 'prefers-reduced-motion': 'no-preference' })
    await show('docked', { undoMs: LONG_UNDO_MS })
    await userEvent.click(option(WALKING))
    await userEvent.click(await screen.findByRole('button', { name: 'Approve and publish' }))
    const ring = () =>
      screen
        .getByRole('list', { name: 'Conversation' })
        .querySelector<HTMLElement>('[style*="--ring-duration"]')!
    const arrow = () =>
      screen.getAllByRole('button', { name: /changes:/ })[0]!.querySelector('svg')!
    expect(getComputedStyle(ring()).animationName).not.toBe('none')
    expect(getComputedStyle(arrow()).transitionDuration).not.toBe('0s')
    await emulateMedia({ 'prefers-reduced-motion': 'reduce' })
    expect(getComputedStyle(ring()).animationName).toBe('none')
    expect(getComputedStyle(arrow()).transitionDuration).toBe('0s')
  })

  it('scrolls the thread smoothly only for a reader who allows motion', async () => {
    await emulateMedia({ 'prefers-reduced-motion': 'no-preference' })
    await show('docked')
    await userEvent.click(option(WALKING))
    const scroller = () => screen.getByRole('list', { name: 'Conversation' }).parentElement!
    expect(getComputedStyle(scroller()).scrollBehavior).toBe('smooth')
    await emulateMedia({ 'prefers-reduced-motion': 'reduce' })
    expect(getComputedStyle(scroller()).scrollBehavior).toBe('auto')
  })
})

describe('live updates', () => {
  const live = (id: number) => ({
    collection: 'articles' as const,
    document: 150,
    self: false,
    event: {
      id,
      at: new Date().toISOString(),
      kind: 'message' as const,
      side: 'owner' as const,
      actorName: 'Nadia',
      body: `Live message ${id}`,
      whole: true,
    },
  })
  const scroller = () => screen.getByRole('list', { name: 'Conversation' }).parentElement!
  const fromEnd = () => scroller().scrollHeight - scroller().scrollTop - scroller().clientHeight
  const scrollTo = async (top: number) => {
    scroller().scrollTop = top
    await new Promise((frame) => requestAnimationFrame(() => requestAnimationFrame(frame)))
  }

  it('follows a new event at the end; scrolled up, it stays and New messages takes the reader down', async () => {
    await emulateMedia({ 'prefers-reduced-motion': 'reduce' })
    await show('docked')
    await page.viewport(ROOMS.docked.window, 480)
    await userEvent.click(option(WALKING))
    await waitFor(() => expect(scroller().scrollHeight).toBeGreaterThan(scroller().clientHeight))
    await scrollTo(scroller().scrollHeight)

    await stream.thread(live(7001))
    await screen.findByText('Live message 7001')
    await waitFor(() => expect(fromEnd()).toBeLessThanOrEqual(1))
    expect(screen.queryByRole('button', { name: 'New messages' })).toBeNull()

    await scrollTo(0)
    await stream.thread(live(7002))
    await screen.findByText('Live message 7002')
    const button = await screen.findByRole('button', { name: 'New messages' })
    expect(scroller().scrollTop).toBe(0)
    await userEvent.click(button)
    expect(fromEnd()).toBeLessThanOrEqual(1)
    await waitFor(() => expect(screen.queryByRole('button', { name: 'New messages' })).toBeNull())
  })
})

describe('axe', () => {
  const isTimedMotion = (animation: Animation) =>
    animation.playState === 'running' && animation.timeline instanceof DocumentTimeline
  const violations = async () => {
    await waitFor(() => expect(document.getAnimations().filter(isTimedMotion)).toHaveLength(0), {
      timeout: 10_000,
    })
    const result = await axe.run(document.body, {
      runOnly: {
        type: 'tag',
        values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'],
      },
    })
    return result.violations.map(({ id, nodes }) => ({
      id,
      nodes: nodes.map((node) => node.target.join(' ')),
    }))
  }
  const paint = (theme: 'light' | 'dark') => {
    document.documentElement.dataset.theme = theme
    document.body.style.background = 'var(--background)'
    document.body.style.color = 'var(--foreground)'
  }

  it.each([
    ['en', 'light'],
    ['en', 'dark'],
    ['ar', 'light'],
    ['ar', 'dark'],
  ] as const)('finds nothing in three columns (%s, %s)', async (locale, theme) => {
    paint(theme)
    await show('docked', { locale })
    expect(await violations()).toEqual([])
  })

  it('finds nothing with every change of a story open', async () => {
    paint('light')
    await show('docked')
    await userEvent.click(option(WALKING))
    for (const closed of screen.queryAllByRole('button', { name: /^Show changes/ }))
      await userEvent.click(closed)
    expect(await violations()).toEqual([])
  })

  it.each(['light', 'dark'] as const)(
    'finds nothing on one pane: list, thread and sheet (%s)',
    async (theme) => {
      paint(theme)
      await show('single')
      expect(await violations()).toEqual([])
      await userEvent.click(option(WALKING))
      await waitFor(() => expect(heading()).toHaveFocus())
      expect(await violations()).toEqual([])
      await openOverlay()
      expect(await violations()).toEqual([])
    },
  )

  it('finds nothing in the drawer, in Arabic', async () => {
    paint('light')
    await show('split', { locale: 'ar' })
    await userEvent.click(screen.getByRole('button', { name: /، افتح التفاصيل$/ }))
    await screen.findByRole('dialog', { name: 'التفاصيل' }, { timeout: 15_000 })
    expect(await violations()).toEqual([])
  })

  it.each(['empty', 'error'] as const)('finds nothing in the %s state', async (scenario) => {
    paint('light')
    await show('docked', { scenario })
    expect(await violations()).toEqual([])
  })
})

describe('on a phone', () => {
  const MIN_TOUCH = 44
  const high = (element: Element) => box(element).height
  const wide = (element: Element) => box(element).width

  it('keeps one h1 in the thread view, as on the list', async () => {
    await show('single')
    expect(screen.getByRole('heading', { level: 1, name: 'Inbox' })).toBeInTheDocument()
    await userEvent.click(option(WALKING))
    await waitFor(() => expect(heading()).toHaveFocus())
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1, name: 'Inbox' })).toBeInTheDocument()
  })

  it('asks for the phone bottom bar to step aside while an item has the screen, and only then', async () => {
    const asks = () => surface().hasAttribute('data-portal-bar-hidden')
    await show('single')
    expect(asks()).toBe(false)
    await userEvent.click(option(WALKING))
    await waitFor(() => expect(heading()).toHaveFocus())
    expect(asks()).toBe(true)
    await userEvent.click(screen.getByRole('button', { name: 'Back to the list' }))
    await waitFor(() => expect(asks()).toBe(false))
  })

  it('opens the last unread update under the Unread filter without leaving the reader without a way out', async () => {
    const onlyUpdate = (data: InboxData) => {
      const update = data.rows.find((r) => r.nature === 'update' && r.unread)!
      return { ...data, rows: [update], threads: {} } satisfies InboxData
    }
    await show('single', { shape: onlyUpdate })
    await userEvent.click(
      within(screen.getByRole('group', { name: 'Views' })).getByRole('button', { name: /Unread/ }),
    )
    await userEvent.click(within(list()).getAllByRole('option')[0]!)
    await waitFor(() => expect(surface().getAttribute('data-pane')).toBe('list'))
    expect(surface().hasAttribute('data-portal-bar-hidden')).toBe(false)
    expect(screen.queryByRole('button', { name: 'Back to the list' })).toBeNull()
  })

  it("runs the composer's hairline across the pane at 1440, with no box at its sides", async () => {
    await show('docked')
    await userEvent.click(option(WALKING))
    await waitFor(() => expect(heading()).toHaveTextContent('Walking through History'))
    const pane = box(column('Open item'))
    const card = box(composer().closest('form')!.firstElementChild!)
    expect(card.left).toBeCloseTo(pane.left, 0)
    expect(card.right).toBeCloseTo(pane.right, 0)
  })

  it('makes every button of the thread a 44 px touch target, with a hit area that takes no room in the header row', async () => {
    await show('single')
    await userEvent.click(option(WALKING))
    await waitFor(() => expect(heading()).toHaveFocus())
    const row = [
      screen.getByRole('button', { name: 'Back to the list' }),
      screen.getByRole('button', { name: 'Previous item' }),
      screen.getByRole('button', { name: 'Next item' }),
      statusButton(),
      screen.getByRole('button', { name: 'Preview' }),
      screen.getByRole('link', { name: 'Edit (opens in a new tab)' }),
    ]
    const targets = [
      screen.getByRole('button', { name: 'Send' }),
      screen.getAllByRole('button', { name: /^Show changes|^Hide changes/ })[0]!,
    ]
    for (const target of row) {
      const { left, width, bottom } = box(target)
      expect(wide(target), target.outerHTML.slice(0, 80)).toBeGreaterThanOrEqual(MIN_TOUCH)
      expect(
        target.contains(document.elementFromPoint(left + width / 2, bottom + 5)),
        target.outerHTML.slice(0, 80),
      ).toBe(true)
    }
    for (const target of targets) {
      expect(high(target), target.outerHTML.slice(0, 80)).toBeGreaterThanOrEqual(MIN_TOUCH)
      expect(wide(target), target.outerHTML.slice(0, 80)).toBeGreaterThanOrEqual(MIN_TOUCH)
    }
  })

  it('makes every History row in the Details sheet a 44 px touch target', async () => {
    await show('single')
    await userEvent.click(option(WALKING))
    const dialog = await openOverlay()
    await userEvent.click(within(dialog).getByRole('tab', { name: 'History' }))
    const rows = await within(dialog).findAllByRole('button', { name: /sent version/ })
    expect(rows.length).toBeGreaterThan(0)
    for (const row of rows) expect(high(row)).toBeGreaterThanOrEqual(MIN_TOUCH)
  })

  it('keeps the compact buttons on one pane in a window wider than a phone', async () => {
    await page.viewport(800, 800)
    document.documentElement.dir = 'ltr'
    await renderInbox({ width: 560 })
    await waitFor(() => expect(layoutOf()).toBe('single'))
    await userEvent.click(option(WALKING))
    await waitFor(() => expect(heading()).toHaveFocus())
    for (const name of ['Back to the list', 'Previous item', 'Send'])
      expect(high(screen.getByRole('button', { name }))).toBeLessThan(MIN_TOUCH)
  })

  it('shows no key hint beside Send on a phone, and shows it where a keyboard is likely', async () => {
    const hint = () => composer().closest('form')!.querySelector<HTMLElement>('[class*="hint"]')!
    await show('single')
    await userEvent.click(option(WALKING))
    await waitFor(() => expect(heading()).toHaveFocus())
    expect(getComputedStyle(hint()).display).toBe('none')
    cleanup()
    await show('docked')
    await userEvent.click(option(WALKING))
    await waitFor(() => expect(heading()).toHaveTextContent('Walking through History'))
    expect(getComputedStyle(hint()).display).not.toBe('none')
  })

  it('points the arrow between two covers down when they stack, in both directions', async () => {
    for (const locale of ['en', 'ar'] as const) {
      document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr'
      const { container, unmount } = renderWithIntl(
        <div
          dir={document.documentElement.dir}
          style={{ container: 'one-inbox / inline-size', inlineSize: 390 }}
        >
          <ChangeParts
            parts={[
              {
                op: 'cover',
                from: { src: '/assets/images/cilas-classroom.jpg', alt: 'Old' },
                to: null,
              },
            ]}
          />
        </div>,
        { locale },
      )
      const arrow = container.querySelector<HTMLElement>('[class*="covers"] > [class*="arrow"]')!
      expect(getComputedStyle(arrow).transform, locale).not.toBe('none')
      expect(getComputedStyle(arrow.firstElementChild!).transform, locale).toBe('none')
      unmount()
    }
  })
})

describe('the undo bar over the page', () => {
  it('never covers the composer: the page ends above it, at any width', async () => {
    const BAR = 64
    for (const width of [1280, 390]) {
      await page.viewport(width, 800)
      const view = await renderInbox({
        frame: (inbox) => (
          <div className={shell.shell} data-portal-shell data-page="spaces">
            <div />
            <main
              className={shell.main}
              style={{ '--pending-bar-block-size': `${BAR}px` } as never}
            >
              <div id="main" className={shell.content}>
                {inbox}
              </div>
            </main>
            <nav className={bar.bar} aria-label="Portal bar">
              <ul className={bar.list} />
            </nav>
          </div>
        ),
      })
      await waitFor(() => expect(layoutOf()).not.toBe(''))
      await userEvent.click(option(WALKING))
      await waitFor(() => expect(composer()).toBeVisible())
      const form = composer().closest('form')!
      expect(box(form).bottom, `width ${width}`).toBeLessThanOrEqual(800 - BAR)
      view.unmount()
    }
  })
})

describe.each(['en', 'ar'] as const)('the Inbox header on a phone (%s)', (locale) => {
  const overlaps = (a: DOMRect, b: DOMRect) =>
    a.left < b.right - 0.5 &&
    b.left < a.right - 0.5 &&
    a.top < b.bottom - 0.5 &&
    b.top < a.bottom - 0.5

  it.each([320, 360, 390])(
    'at %i px has no type chips and no Keys button, and nothing overlaps',
    async (width) => {
      await page.viewport(width, 800)
      document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr'
      await renderInbox({ locale, width })
      await waitFor(() => expect(layoutOf()).toBe('single'))
      expect(screen.queryByRole('group', { name: /Type|النوع/ })).toBeNull()
      expect(document.querySelector('[aria-keyshortcuts="?"]')).not.toBeVisible()
      const controls = [
        screen.getByRole('heading', { level: 1 }),
        screen.getByRole('searchbox').parentElement!,
        screen.getByRole('button', { name: /^(Newest|الأحدث)/ }),
        document.querySelector<HTMLElement>('[class*="tabs"]')!,
      ].map(box)
      controls.forEach((first, index) =>
        controls.slice(index + 1).forEach((second) => expect(overlaps(first, second)).toBe(false)),
      )
      for (const control of controls) {
        expect(control.left).toBeGreaterThanOrEqual(-0.5)
        expect(control.right).toBeLessThanOrEqual(width + 0.5)
      }
    },
  )

  it('keeps the type filter in the Sort menu', async () => {
    await page.viewport(390, 800)
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr'
    await renderInbox({ locale, width: 390 })
    await waitFor(() => expect(layoutOf()).toBe('single'))
    await userEvent.click(screen.getByRole('button', { name: /^(Newest|الأحدث)/ }))
    const menu = await screen.findByRole('menu')
    expect(within(menu).getAllByRole('menuitemradio').length).toBeGreaterThan(3)
  })
})

it('shows the type chips and the Keys button at 1440 px', async () => {
  await show('docked')
  expect(screen.getByRole('group', { name: 'Type' })).toBeVisible()
  expect(screen.getByRole('button', { name: 'Keys' })).toBeVisible()
})

describe('the header follows the room of the Inbox, not the window', () => {
  const sortTypes = async () => {
    await userEvent.click(screen.getByRole('button', { name: /^Newest/ }))
    const menu = await screen.findByRole('menu', {}, { timeout: 15_000 })
    const types = within(menu)
      .getAllByRole('menuitemradio')
      .filter((item) =>
        /^(Article|Course|Publication|Applicants|Update) /.test(item.textContent ?? ''),
      )
    await userEvent.keyboard('{Escape}')
    return types
  }

  it('in a 700 px Inbox on a 1440 px window hides the chips and Keys, and the Sort menu has the types', async () => {
    await page.viewport(1440, 800)
    await renderInbox({ width: 700 })
    await waitFor(() => expect(layoutOf()).toBe('single'))
    expect(screen.queryByRole('group', { name: 'Type' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Keys' })).toBeNull()
    expect(await sortTypes()).not.toHaveLength(0)
  })

  it('in the split room keeps the chips in the header row, and the Sort menu has the types too', async () => {
    await show('split')
    const header = box(document.querySelector('[data-portal-page-header]')!)
    expect(header.height).toBeLessThanOrEqual(53)
    expect(screen.getByRole('group', { name: 'Type' })).toBeVisible()
    expect(await sortTypes()).not.toHaveLength(0)
  })

  it('in the docked room leaves the types out of the Sort menu', async () => {
    await show('docked')
    expect(await sortTypes()).toHaveLength(0)
  })

  it('draws the chips quiet: no fill, an ink edge on the one that is on (taste T-058)', async () => {
    await show('docked')
    const surfaceOf = (chip: HTMLElement) =>
      getComputedStyle(chip.firstElementChild!.firstElementChild!)
    const chip = () => screen.getByRole('button', { name: /^Publication/ })
    expect(surfaceOf(chip()).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    await userEvent.click(chip())
    await waitFor(() => expect(chip()).toHaveAttribute('aria-pressed', 'true'))
    await waitFor(() =>
      expect(surfaceOf(chip()).borderTopColor).toBe(getComputedStyle(document.body).color),
    )
    expect(surfaceOf(chip()).backgroundColor).toBe('rgba(0, 0, 0, 0)')
  })
})
