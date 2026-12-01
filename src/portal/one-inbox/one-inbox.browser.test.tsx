import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import axe from 'axe-core'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'

import '../../app/(frontend)/styles.css'
import '../../components/arc/foundation.css'
import '../theme/tokens.css'
import shell from '../nav/shell.module.css'
import { emulateMedia } from '../../../testing/media.test-utils'
import { renderInbox } from './one-inbox.test-utils'

afterEach(() => {
  cleanup()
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
const statusButton = () => screen.getByRole('button', { name: /, open details$/ })
const box = (element: Element) => element.getBoundingClientRect()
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
  it('with 1000 px or more shows the list, the thread and Details side by side', async () => {
    await show('docked')
    const details = screen.getByRole('complementary', { name: 'Details' })
    const [first, second, third] = [column('Inbox items'), column('Open item'), details].map(box)
    expect(first!.right).toBeLessThanOrEqual(second!.left + 1)
    expect(second!.right).toBeLessThanOrEqual(third!.left + 1)
    expect(screen.queryByRole('button', { name: /, open details$/ })).toBeNull()
  })

  it('with 720 to 999 px keeps the list and the thread, and Details opens as a drawer', async () => {
    await show('split')
    expect(screen.queryByRole('complementary', { name: 'Details' })).toBeNull()
    expect(box(column('Inbox items')).right).toBeLessThanOrEqual(box(column('Open item')).left + 1)
    const drawer = await openOverlay()
    expect(within(drawer).getByRole('button', { name: 'Approve and publish' })).toBeVisible()
    await waitFor(() => expect(box(drawer).right).toBeGreaterThanOrEqual(1023))
    expect(box(drawer).width).toBeLessThan(400)
  })

  it('under 720 px shows one pane at a time, and Details opens as a bottom sheet', async () => {
    await show('single')
    expect(screen.queryByRole('textbox')).toBeNull()
    await userEvent.click(option(WALKING))
    await waitFor(() => expect(heading()).toHaveFocus())
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(screen.getByRole('textbox')).toBeVisible()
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

  it('gives touch targets of 44 px on one pane', async () => {
    await show('single')
    await userEvent.click(option(WALKING))
    await waitFor(() => expect(heading()).toHaveFocus())
    const targets = [
      screen.getByRole('button', { name: 'Back to the list' }),
      screen.getByRole('button', { name: 'Send message' }),
      screen.getByRole('link', { name: 'Open in dashboard' }),
      ...screen.getAllByRole('button', { name: /^(Show|Hide) changes/ }),
    ]
    for (const target of targets) expect(box(target).height).toBeGreaterThanOrEqual(44)
    const status = box(statusButton())
    const above = document.elementFromPoint(status.left + status.width / 2, status.top - 8)
    expect(above).toBe(statusButton())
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
    'has a 36 px tile at the start and four short lines (%s)',
    async (locale) => {
      await show('docked', { locale })
      const { entry, tile } = lines(locale === 'en' ? /Materialities of Empire/ : /من يملكُ الخيل/)
      expect([tile.width, tile.height]).toEqual([36, 36])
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

describe('inside the real portal surface', () => {
  const showInShell = (rail: number) => renderInbox({ frame: (inbox) => shellAround(rail, inbox) })
  const shellAround = (rail: number, inbox: ReactNode) => (
    <div className={shell.shell} data-portal-shell data-page="spaces">
      <div style={{ inlineSize: rail }} />
      <main className={shell.main}>
        <div id="main" className={`${shell.content} mx-auto w-full max-w-300`}>
          {inbox}
        </div>
      </main>
    </div>
  )
  const main = () => surface().closest('main')!

  it('at 1280 with the sidebar open fills the surface in three columns, with no page scroll', async () => {
    await page.viewport(1280, 800)
    await showInShell(256)
    await waitFor(() => expect(layoutOf()).toBe('docked'))
    expect(getComputedStyle(main()).padding).toBe('0px')
    expect(box(surface()).width).toBe(box(main()).width)
    expect(box(surface()).bottom).toBeLessThanOrEqual(800)
    expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(800)
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(1280)
  })

  it('on a wide screen takes the whole width, past the cap of other pages', async () => {
    await page.viewport(1800, 800)
    await showInShell(256)
    await waitFor(() => expect(layoutOf()).toBe('docked'))
    expect(box(surface()).width).toBeGreaterThan(1500)
    expect(box(surface()).width).toBe(box(main()).width)
  })

  it('on a phone keeps the message box above the bottom bar', async () => {
    await page.viewport(390, 700)
    await showInShell(0)
    await waitFor(() => expect(layoutOf()).toBe('single'))
    await userEvent.click(option(WALKING))
    await waitFor(() => expect(heading()).toHaveFocus())
    expect(
      getComputedStyle(document.documentElement).getPropertyValue('--portal-bar-height').trim(),
    ).not.toBe('')
    const send = box(screen.getByRole('button', { name: 'Send message' }))
    expect(box(screen.getByRole('textbox')).bottom).toBeLessThanOrEqual(700 - 65)
    expect(send.bottom).toBeLessThanOrEqual(700 - 65)
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(390)
  })
})

describe('keyboard', () => {
  const enterList = async () => {
    screen.getByRole('button', { name: 'Keys' }).focus()
    for (let presses = 0; presses < 30 && !list().contains(document.activeElement); presses++)
      await userEvent.keyboard('{Tab}')
    expect(list()).toContainElement(document.activeElement as HTMLElement)
  }

  it('Tab goes from the list to the thread, the message box, then Details', async () => {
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
            : at.closest('form')
              ? 'send'
              : 'thread'
      if (regions.at(-1) !== region) regions.push(region)
    }
    expect(regions).toEqual(['thread', 'message box', 'send', 'details'])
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
    const ring = () => document.querySelector<HTMLElement>('aside [aria-hidden="true"][style]')!
    const arrow = () =>
      screen.getAllByRole('button', { name: /changes:/ })[0]!.querySelector('svg')!
    expect(getComputedStyle(ring()).animationName).not.toBe('none')
    expect(getComputedStyle(arrow()).transitionDuration).not.toBe('0s')
    await emulateMedia({ 'prefers-reduced-motion': 'reduce' })
    expect(getComputedStyle(ring()).animationName).toBe('none')
    expect(getComputedStyle(arrow()).transitionDuration).toBe('0s')
  })
})

describe('axe', () => {
  const violations = async () => {
    await waitFor(
      () =>
        expect(
          document.getAnimations().filter((animation) => animation.playState === 'running'),
        ).toHaveLength(0),
      { timeout: 10_000 },
    )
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
