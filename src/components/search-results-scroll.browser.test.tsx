import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { SearchResults } from '@/components/search-results'
import type { SearchSort } from '@/lib/search-config'

import { renderWithIntl } from '../../testing/intl.test-utils'

const rowsOf = (prefix: string, count: number) =>
  Array.from({ length: count }, (_, index) => ({
    id: `articles:${prefix}-${index}`,
    collection: 'articles' as const,
    hit: {
      objectID: `${prefix}-${index}`,
      title_en: `${prefix} ${index}`,
      _highlightResult: { title_en: { value: `${prefix} ${index}`, matchLevel: 'none' } },
    },
  }))

const choices = [
  { id: 'articles', label: 'Articles' },
  { id: 'people', label: 'People' },
]

// WARNING: browser tests load no Tailwind; without these utilities the list is as tall as its rows and never scrolls.
const layout = `.flex{display:flex}.flex-col{flex-direction:column}.flex-1{flex:1 1 0%}.min-h-0{min-height:0}`

function Harness() {
  const [query, setQuery] = useState('broad')
  const [sort, setSort] = useState<SearchSort>('relevance')
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set())
  const [pages, setPages] = useState(1)
  const ask =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value)
      setPages(1)
    }
  const rows = rowsOf(`${query}-${sort}-${hidden.size}`, 12 * pages)
  return (
    <div style={{ height: 520 }}>
      <style>{layout}</style>
      <SearchResults
        query={query}
        onQueryChange={ask(setQuery)}
        onClose={() => {}}
        facets={choices}
        hiddenFacets={hidden}
        onToggleFacet={(id) => {
          setHidden((previous) => {
            const next = new Set(previous)
            if (!next.delete(id)) next.add(id)
            return next
          })
          setPages(1)
        }}
        onClearFilters={() => {
          setHidden(new Set())
          setPages(1)
        }}
        rows={rows}
        sectionOf={() => ({ label: 'Article', icon: null })}
        total={96}
        hasMore
        onShowMore={() => setPages((count) => count + 1)}
        seconds={null}
        searching={false}
        failed={false}
        sort={sort}
        onSortChange={ask(setSort)}
        onOpen={() => {}}
      />
    </div>
  )
}

const viewportOf = () => screen.getByRole('listbox').parentElement!.parentElement as HTMLElement

async function scrollDown() {
  const viewport = viewportOf()
  expect(viewport.scrollHeight).toBeGreaterThan(viewport.clientHeight + 200)
  viewport.scrollTop = 300
  await waitFor(() => expect(viewport.scrollTop).toBeGreaterThan(0))
  return viewport.scrollTop
}

const firstRowIs = (prefix: string) =>
  waitFor(() =>
    expect(within(screen.getByRole('listbox')).getAllByRole('option')[0]).toHaveTextContent(
      `${prefix} 0`,
    ),
  )

const firstRowShows = () => {
  const viewport = viewportOf().getBoundingClientRect()
  const first = within(screen.getByRole('listbox')).getAllByRole('option')[0]!
  const row = first.getBoundingClientRect()
  expect(row.top).toBeGreaterThanOrEqual(viewport.top)
  expect(row.bottom).toBeLessThanOrEqual(viewport.bottom)
}

afterEach(cleanup)

describe('search results scroll', () => {
  it('returns to the top for a new query and shows its first result', async () => {
    renderWithIntl(<Harness />)
    await scrollDown()
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'narrow' } })
    await firstRowIs('narrow-relevance-0')
    expect(viewportOf().scrollTop).toBe(0)
    firstRowShows()
  })

  it('returns to the top for a new sort', async () => {
    renderWithIntl(<Harness />)
    await scrollDown()
    fireEvent.click(screen.getByRole('button', { name: 'Newest' }))
    await firstRowIs('broad-newest-0')
    expect(viewportOf().scrollTop).toBe(0)
    firstRowShows()
  })

  it('returns to the top when a filter is toggled and when filters are cleared', async () => {
    renderWithIntl(<Harness />)
    await scrollDown()
    const lane = within(screen.getByRole('complementary'))
    fireEvent.click(lane.getByRole('checkbox', { name: 'People' }))
    await firstRowIs('broad-relevance-1')
    expect(viewportOf().scrollTop).toBe(0)
    await scrollDown()
    fireEvent.click(lane.getByRole('button', { name: 'Clear all' }))
    await firstRowIs('broad-relevance-0')
    expect(viewportOf().scrollTop).toBe(0)
    firstRowShows()
  })

  it('does not pull the scroll back to a cursor row of the old results', async () => {
    renderWithIntl(<Harness />)
    const field = screen.getByRole('combobox')
    for (let step = 0; step < 10; step++) fireEvent.keyDown(field, { key: 'ArrowDown' })
    await waitFor(() => expect(viewportOf().scrollTop).toBeGreaterThan(0))
    fireEvent.click(screen.getByRole('button', { name: 'Newest' }))
    await firstRowIs('broad-newest-0')
    expect(viewportOf().scrollTop).toBe(0)
    expect(screen.queryByRole('option', { selected: true })).toBeNull()
  })

  it('keeps the scroll when more results are appended to the same question', async () => {
    renderWithIntl(<Harness />)
    const before = await scrollDown()
    const rowsBefore = screen.getAllByRole('option').length
    fireEvent.click(screen.getByRole('button', { name: 'Show more results' }))
    await waitFor(() => expect(screen.getAllByRole('option').length).toBeGreaterThan(rowsBefore))
    expect(viewportOf().scrollTop).toBe(before)
  })
})
