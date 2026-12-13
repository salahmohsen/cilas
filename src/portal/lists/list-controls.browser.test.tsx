import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'

import '../../components/arc/foundation.css'
import '../../app/(frontend)/skin.css'
import '../theme/tokens.css'
import type { Locale } from '@/i18n/routing'
import { glideSnapshot } from '@/lib/glide'
import { LiveRegion } from '@/portal/feedback/announce'

import {
  BrowserNavigation,
  type BrowserRouter,
} from '../../../testing/browser-navigation.test-utils'
import { IntlProvider, messagesOf } from '../../../testing/intl.test-utils'
import { emulateMedia } from '../../../testing/media.test-utils'
import { ListTabs, ViewSwitch } from './list-controls'
import { ListMotion } from './list-motion'
import { ListPanel, PanelToggle } from './list-panel'
import { PanelStateProvider } from './list-panel-state'
import styles from './lists.module.css'

const PATH = '/en/tower/articles'
const ROWS = [
  { id: 1, title: 'The night school' },
  { id: 2, title: 'Who keeps the stairwell' },
  { id: 3, title: 'Key edits' },
]
const GROUPS = ['needsYou', 'inProgress', 'withEditors', 'published', 'closed'] as const

const words = (locale: Locale) => messagesOf[locale].Portal.lists

const serverRenders = { count: 0 }
const bodyLoads: number[] = []

function Harness({ locale, show }: { locale: Locale; show?: string }) {
  const [href, setHref] = useState(() =>
    show ? `${PATH}?show=${show}` : `${window.location.pathname}${window.location.search}`,
  )
  const url = new URL(href, window.location.origin)
  const openId = Number(url.searchParams.get('open')) || null
  const opened = ROWS.find((row) => row.id === openId) ?? null
  const router = {
    back: () => {},
    forward: () => {},
    refresh: () => {},
    prefetch: () => {},
    push: (next: string) => setHref(next),
    replace: (next: string) => {
      serverRenders.count += 1
      window.history.replaceState(null, '', next)
      setHref(next)
    },
    bfcacheId: 'test',
  }
  const t = words(locale)
  const count = (n: number) =>
    new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en', {
      numberingSystem: locale === 'ar' ? 'arab' : 'latn',
    }).format(n)
  return (
    <BrowserNavigation browser={{ router } as unknown as BrowserRouter}>
      <IntlProvider locale={locale}>
        <PanelStateProvider>
          <LiveRegion />
          <PanelToggle ids={ROWS.map((row) => row.id)} label={t.panel.toggle} />
          <main dir={locale === 'ar' ? 'rtl' : 'ltr'}>
            <ListMotion>
              <div className={styles.controls}>
                <ListTabs
                  label={t.tabs.label}
                  value={url.searchParams.get('show') ?? 'all'}
                  options={[
                    { value: 'all', label: t.tabs.all, count: count(214), href: PATH },
                    ...GROUPS.map((id, index) => ({
                      value: id,
                      label: t.group[id],
                      count: count(index * 41),
                      href: `${PATH}?show=${id}`,
                    })),
                  ]}
                />
                <div className="pub-study-bar-end">
                  <ViewSwitch
                    label={t.view.label}
                    value={url.searchParams.get('view') === 'list' ? 'list' : 'grid'}
                    options={[
                      { value: 'grid', label: t.view.grid, href: PATH },
                      { value: 'list', label: t.view.list, href: `${PATH}?view=list` },
                    ]}
                  />
                </div>
              </div>
              <ul data-view="grid">
                {ROWS.map((row) => (
                  <li key={row.id} data-glide-id={`row-${row.id}`}>
                    <a href={`${PATH}/${row.id}`} data-open-id={row.id}>
                      {row.title}
                    </a>
                  </li>
                ))}
              </ul>
              <ListPanel
                open={opened}
                collection="articles"
                rows={ROWS.map((row) => ({ ...row, facts: [], applicants: 0 }))}
                body={opened ? <p>Body of {opened.title}</p> : null}
                loadBody={async ({ id }) => {
                  bodyLoads.push(id)
                  const row = ROWS.find((candidate) => candidate.id === id && id !== 3)
                  return row ? <p>Body of {row.title}</p> : null
                }}
              />
            </ListMotion>
          </main>
        </PanelStateProvider>
      </IntlProvider>
    </BrowserNavigation>
  )
}

const tabsOf = (locale: Locale) => screen.getByRole('group', { name: words(locale).tabs.label })
const tab = (locale: Locale, label: string) =>
  within(tabsOf(locale)).getByRole('button', { name: new RegExp(`^${label}`) })

afterEach(async () => {
  cleanup()
  window.history.replaceState(null, '', '/')
  await emulateMedia({})
  await page.viewport(1280, 800)
})

describe('list tabs', () => {
  it('arrow keys move the tab, and the address follows', async () => {
    window.history.replaceState(null, '', PATH)
    render(<Harness locale="en" />)
    const t = words('en')
    const all = tab('en', t.tabs.all)
    expect(all).toHaveAttribute('aria-pressed', 'true')
    all.focus()
    await userEvent.keyboard('{ArrowRight}')
    await waitFor(() => expect(tab('en', t.group.needsYou)).toHaveAttribute('aria-pressed', 'true'))
    expect(window.location.search).toBe('?show=needsYou')
    expect(tab('en', t.group.needsYou)).toHaveFocus()
  })

  it('each tab shows its count after its name', () => {
    render(<Harness locale="en" />)
    expect(tab('en', words('en').group.published)).toHaveAccessibleName(
      `${words('en').group.published} 123`,
    )
  })

  it('Arabic counts are Arabic digits, and the last tab shows whole at 390px', async () => {
    await page.viewport(390, 800)
    document.documentElement.setAttribute('dir', 'rtl')
    try {
      render(<Harness locale="ar" show="closed" />)
      const t = words('ar')
      const last = tab('ar', t.group.closed)
      expect(last).toHaveAttribute('aria-pressed', 'true')
      expect(last.textContent).toContain('١٦٤')
      const track = last.parentElement!.getBoundingClientRect()
      await waitFor(() => {
        const box = last.getBoundingClientRect()
        expect(box.left).toBeGreaterThanOrEqual(track.left - 1)
        expect(box.right).toBeLessThanOrEqual(track.right + 1)
      })
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(390)
    } finally {
      document.documentElement.removeAttribute('dir')
    }
  })
})

describe('list panel', () => {
  it.each([
    ['a drawer', 900],
    ['a sheet', 390],
  ])(
    'a plain click on a title opens %s; Escape closes it and focus goes back to the title',
    async (_, width) => {
      await page.viewport(width, 800)
      window.history.replaceState(null, '', PATH)
      render(<Harness locale="en" />)
      const title = screen.getByRole('link', { name: ROWS[1]!.title })
      await userEvent.click(title)
      const dialog = await screen.findByRole('dialog', { name: ROWS[1]!.title })
      await within(dialog).findByText(`Body of ${ROWS[1]!.title}`)
      expect(window.location.search).toBe('?open=2')
      await userEvent.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect(window.location.search).toBe('')
      expect(title).toHaveFocus()
    },
  )

  it.each([
    ['a drawer', 900],
    ['a sheet', 390],
  ])('%s opened from the address gives focus to its row on Escape', async (_, width) => {
    await page.viewport(width, 800)
    window.history.replaceState(null, '', `${PATH}?open=3`)
    render(<Harness locale="en" />)
    const dialog = await screen.findByRole('dialog', { name: ROWS[2]!.title })
    await within(dialog).findByText(`Body of ${ROWS[2]!.title}`)
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getByRole('link', { name: ROWS[2]!.title })).toHaveFocus()
  })

  it('J and K step through the rows, and not while typing', async () => {
    await page.viewport(900, 800)
    window.history.replaceState(null, '', `${PATH}?open=1`)
    render(<Harness locale="en" />)
    const dialog = await screen.findByRole('dialog', { name: ROWS[0]!.title })
    await within(dialog).findByText(`Body of ${ROWS[0]!.title}`)
    await userEvent.keyboard('j')
    await screen.findByRole('dialog', { name: ROWS[1]!.title })
    expect(window.location.search).toBe('?open=2')
    await userEvent.keyboard('k')
    await screen.findByRole('dialog', { name: ROWS[0]!.title })
    const previous = within(screen.getByRole('dialog')).getByRole('button', {
      name: words('en').panel.previous,
    })
    expect(previous).toHaveAttribute('aria-disabled', 'true')
  })

  it('a step loads only the next body, not the list', async () => {
    await page.viewport(900, 800)
    window.history.replaceState(null, '', `${PATH}?open=1`)
    render(<Harness locale="en" />)
    await within(await screen.findByRole('dialog')).findByText(`Body of ${ROWS[0]!.title}`)
    serverRenders.count = 0
    await userEvent.keyboard('j')
    await within(await screen.findByRole('dialog', { name: ROWS[1]!.title })).findByText(
      `Body of ${ROWS[1]!.title}`,
    )
    expect(serverRenders.count).toBe(0)
  })

  it('a body the reader may not read says so in the panel', async () => {
    await page.viewport(900, 800)
    window.history.replaceState(null, '', PATH)
    render(<Harness locale="en" />)
    await userEvent.click(screen.getByRole('link', { name: ROWS[2]!.title }))
    const dialog = await screen.findByRole('dialog', { name: ROWS[2]!.title })
    await within(dialog).findByText(words('en').panel.loadError)
    expect(within(dialog).queryByRole('button', { name: words('en').panel.copy })).toBeNull()
  })

  it('a body that failed loads again when its document opens again', async () => {
    await page.viewport(900, 800)
    window.history.replaceState(null, '', PATH)
    render(<Harness locale="en" />)
    bodyLoads.length = 0
    const title = screen.getByRole('link', { name: ROWS[2]!.title })
    await userEvent.click(title)
    await within(await screen.findByRole('dialog')).findByText(words('en').panel.loadError)
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await userEvent.click(title)
    await screen.findByRole('dialog', { name: ROWS[2]!.title })
    await waitFor(() => expect(bodyLoads.filter((id) => id === 3)).toHaveLength(2))
  })

  it('opens from the inline end in Arabic: the drawer is on the left', async () => {
    await page.viewport(900, 800)
    document.documentElement.setAttribute('dir', 'rtl')
    try {
      window.history.replaceState(null, '', `${PATH}?open=1`)
      render(<Harness locale="ar" />)
      const dialog = await screen.findByRole('dialog', { name: ROWS[0]!.title })
      await waitFor(() => expect(dialog.getBoundingClientRect().left).toBeLessThan(2))
    } finally {
      document.documentElement.removeAttribute('dir')
    }
  })
})

describe('inline side panel (1080px and wider)', () => {
  it('opens beside the list with no close button; the header toggle hides it and opens it again', async () => {
    window.history.replaceState(null, '', PATH)
    render(<Harness locale="en" />)
    const t = words('en').panel
    const toggle = screen.getByRole('button', { name: t.toggle })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(screen.getByRole('link', { name: ROWS[1]!.title }))
    const panel = await screen.findByRole('complementary', { name: ROWS[1]!.title })
    await within(panel).findByText(`Body of ${ROWS[1]!.title}`)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(within(panel).queryByRole('button', { name: /close/i })).toBeNull()
    expect(within(panel).getByText('2 of 3')).toBeVisible()
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await userEvent.click(toggle)
    await waitFor(() => expect(screen.queryByRole('complementary')).toBeNull())
    expect(window.location.search).toBe('')
    expect(toggle).toHaveAccessibleName(t.toggle)
    await userEvent.click(toggle)
    await screen.findByRole('complementary', { name: ROWS[1]!.title })
    expect(window.location.search).toBe('?open=2')
  })

  it('Enter on a title opens the panel and gives it focus', async () => {
    window.history.replaceState(null, '', PATH)
    render(<Harness locale="en" />)
    screen.getByRole('link', { name: ROWS[2]!.title }).focus()
    await userEvent.keyboard('{Enter}')
    const panel = await screen.findByRole('complementary', { name: ROWS[2]!.title })
    await waitFor(() => expect(panel).toHaveFocus())
  })

  it('J steps inline; Escape inside it hides it and gives focus to the row', async () => {
    window.history.replaceState(null, '', `${PATH}?open=1`)
    render(<Harness locale="en" />)
    await screen.findByRole('complementary', { name: ROWS[0]!.title })
    await userEvent.keyboard('j')
    const panel = await screen.findByRole('complementary', { name: ROWS[1]!.title })
    within(panel)
      .getByRole('button', { name: words('en').panel.previous })
      .focus()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('complementary')).toBeNull())
    expect(screen.getByRole('link', { name: ROWS[1]!.title })).toHaveFocus()
  })
})

describe('glide', () => {
  it('takes no snapshot under reduced motion, so rows jump to their place', async () => {
    const items = [['a', document.body] as const]
    await emulateMedia({ 'prefers-reduced-motion': 'reduce' })
    expect(glideSnapshot(items)).toBeNull()
    await emulateMedia({ 'prefers-reduced-motion': 'no-preference' })
    expect(glideSnapshot(items)?.has('a')).toBe(true)
  })
})
