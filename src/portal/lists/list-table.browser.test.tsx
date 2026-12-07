import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'

import '../../components/arc/foundation.css'
import '../../app/(frontend)/skin.css'
import '../theme/tokens.css'
import type { Locale } from '@/i18n/routing'

import {
  BrowserNavigation,
  type BrowserRouter,
} from '../../../testing/browser-navigation.test-utils'
import { IntlProvider, messagesOf } from '../../../testing/intl.test-utils'
import type { ListSort } from './list-params'
import { ListMotion } from './list-motion'
import { ListPanel } from './list-panel'
import { PanelStateProvider } from './list-panel-state'
import { ListTable } from './list-table'

const PATH = '/en/tower/articles'
const ROWS = [
  { id: 1, title: 'The night school', updated: '2 days ago' },
  { id: 2, title: 'Who keeps the stairwell', updated: '5 days ago' },
]

const words = (locale: Locale) => messagesOf[locale].Portal.lists

function Harness({
  locale,
  sort = { key: 'updated', direction: 'desc' },
  asked,
}: {
  locale: Locale
  sort?: ListSort
  asked: string[]
}) {
  const t = words(locale)
  const router = {
    back: () => {},
    forward: () => {},
    refresh: () => {},
    prefetch: () => {},
    push: () => {},
    replace: (next: string) => asked.push(next),
    bfcacheId: 'test',
  }
  return (
    <BrowserNavigation browser={{ router } as unknown as BrowserRouter}>
      <IntlProvider locale={locale}>
        <PanelStateProvider>
          <main dir={locale === 'ar' ? 'rtl' : 'ltr'}>
            <ListMotion>
              <ListTable
                caption="Articles in Published"
                columns={[
                  { key: 'title', label: t.table.title, sortsBy: 'title', width: '50%' },
                  { key: 'status', label: t.table.status, width: '30%' },
                  { key: 'updated', label: t.table.updated, sortsBy: 'updated', width: '20%' },
                ]}
                rows={ROWS.map((row) => ({
                  id: row.id,
                  cells: {
                    title: (
                      <a href={`${PATH}/${row.id}`} data-open-id={row.id}>
                        {row.title}
                      </a>
                    ),
                    status: <span>Published</span>,
                    updated: <time>{row.updated}</time>,
                  },
                }))}
                sort={sort}
                sortHrefs={{
                  title: { asc: `${PATH}?sort=title`, desc: `${PATH}?sort=-title` },
                  updated: { asc: `${PATH}?sort=updated`, desc: PATH },
                }}
              />
              <ListPanel
                open={null}
                collection="articles"
                rows={ROWS.map((row) => ({ id: row.id, title: row.title, facts: [] }))}
                body={null}
                loadBody={async ({ id }) => <p>Body of {id}</p>}
              />
            </ListMotion>
          </main>
        </PanelStateProvider>
      </IntlProvider>
    </BrowserNavigation>
  )
}

afterEach(async () => {
  cleanup()
  window.history.replaceState(null, '', '/')
  await page.viewport(1280, 800)
})

const header = (name: RegExp) => screen.getByRole('button', { name })

describe('list table', () => {
  it('shows the server order, and a header asks the server for the next one', async () => {
    window.history.replaceState(null, '', PATH)
    const asked: string[] = []
    render(<Harness locale="en" asked={asked} />)
    const t = words('en').table
    expect(screen.getByRole('columnheader', { name: new RegExp(t.updated) })).toHaveAttribute(
      'aria-sort',
      'descending',
    )
    expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual(
      ROWS.map((row) => row.title),
    )
    await userEvent.click(header(new RegExp(t.updated)))
    await waitFor(() => expect(asked).toEqual([`${PATH}?sort=updated`]))
    await userEvent.click(header(new RegExp(t.title)))
    await waitFor(() => expect(asked.at(-1)).toBe(`${PATH}?sort=title`))
    expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual(
      ROWS.map((row) => row.title),
    )
  })

  it('a date column sorts newest first on its first press', async () => {
    const asked: string[] = []
    render(<Harness locale="en" asked={asked} sort={{ key: 'title', direction: 'asc' }} />)
    await userEvent.click(header(new RegExp(words('en').table.updated)))
    await waitFor(() => expect(asked).toEqual([PATH]))
  })

  it('a click on a row, outside its links, opens the side panel; Escape gives focus to its title', async () => {
    window.history.replaceState(null, '', PATH)
    render(<Harness locale="en" asked={[]} />)
    const row = screen.getByRole('row', { name: new RegExp(ROWS[1]!.title) })
    await userEvent.click(within(row).getByText(ROWS[1]!.updated))
    const panel = await screen.findByRole('complementary', { name: ROWS[1]!.title })
    await within(panel).findByText('Body of 2')
    expect(window.location.search).toBe('?open=2')
    within(panel)
      .getByRole('button', { name: words('en').panel.previous })
      .focus()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('complementary')).toBeNull())
    expect(screen.getByRole('link', { name: ROWS[1]!.title })).toHaveFocus()
  })

  it('in Arabic the sort buttons speak Arabic and the cells start on the right', async () => {
    document.documentElement.setAttribute('dir', 'rtl')
    try {
      render(<Harness locale="ar" asked={[]} />)
      const t = words('ar').table
      const sortBy = screen.getByRole('button', { name: new RegExp(`^.*${t.title}`) })
      expect(sortBy.getAttribute('aria-label')).toContain(t.title)
      expect(sortBy.getAttribute('aria-label')).not.toMatch(/Sort/)
      const cell = screen.getByText(ROWS[0]!.updated).closest('td')!
      const box = cell.getBoundingClientRect()
      const text = screen.getByText(ROWS[0]!.updated).getBoundingClientRect()
      expect(getComputedStyle(cell).textAlign).toBe('start')
      expect(box.right - text.right).toBeLessThan(text.left - box.left)
    } finally {
      document.documentElement.removeAttribute('dir')
    }
  })

  it('folds to two-line rows on a phone, with no sideways scroll', async () => {
    await page.viewport(390, 800)
    render(<Harness locale="en" asked={[]} />)
    await waitFor(() => expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(390))
  })
})
