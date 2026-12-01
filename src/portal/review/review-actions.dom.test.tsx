import { act, cleanup, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { renderInPortal, row } from '../../../testing/review-pane.test-utils'
import { draftId, draftOf, saveDraft, setRefusal } from './review-drafts'
import { ReviewActions, type ReviewActionsPane } from './review-actions'
import { ReviewList } from './review-list'

const article: ReviewActionsPane = {
  collection: 'articles',
  id: 1,
  title: 'Article 1',
  updatedAt: '2036-03-01T10:00:00.000Z',
  waitsOnAdmin: true,
  asked: null,
  requestedTier: 'public',
  cycles: [],
  live: null,
  newFellows: [],
}
const course: ReviewActionsPane = {
  ...article,
  collection: 'courses',
  title: 'A course',
  requestedTier: null,
  cycles: [{ id: 4, title: 'Spring 2036' }],
  newFellows: ['Mona'],
}

const listOf = (collection: 'articles' | 'courses') => {
  const rows = [1, 2, 3].map((id) =>
    row(id, collection === 'courses' ? { collection, kind: 'course' } : {}),
  )
  const refs = rows.map((r) => ({
    key: `review:${collection}:${r.id}`,
    path: `/spaces/review/${collection}/${r.id}`,
  }))
  return { rows, refs }
}
let stamps = 0
const fresh = (pane: ReviewActionsPane) =>
  ({
    ...pane,
    updatedAt: `2036-03-01T10:00:${String(++stamps).padStart(2, '0')}.000Z`,
  }) satisfies ReviewActionsPane
const NOW = new Date('2036-03-04T10:00:00.000Z')

function Harness({
  pane = article,
  paneKey = 'a',
}: {
  pane?: ReviewActionsPane
  paneKey?: string
}) {
  const { rows, refs } = listOf(pane.collection === 'courses' ? 'courses' : 'articles')
  return (
    <>
      <ReviewList rows={rows} selected={`review:${pane.collection}:1`} now={NOW} locale="en" />
      <ReviewActions key={paneKey} pane={pane} rows={refs} />
    </>
  )
}

const setup = (
  reply: () => Promise<Response> = async () => Response.json({ emailed: true }),
  pane = fresh(article),
) => {
  const fetcher = vi.fn()
  const view = renderInPortal(<Harness pane={pane} />, {
    fetcher: async (...args) => {
      fetcher(...args)
      return reply()
    },
  })
  return { fetcher, pane, ...view }
}

const link = (id: number, collection = 'articles') =>
  document.querySelector<HTMLElement>(`[data-review-link="review:${collection}:${id}"]`)!
const pendingRow = (id: number, collection = 'articles') => link(id, collection).closest('li')!
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const settle = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

beforeEach(() => {
  vi.useFakeTimers()
  // oxlint-disable-next-line landmines-testing/no-test-doubles -- jsdom has no matchMedia, which the ring reads.
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  })
  for (const { key } of [...listOf('articles').refs, ...listOf('courses').refs])
    setRefusal(key, null)
})
afterEach(async () => {
  cleanup()
  window.history.pushState(null, '', '/')
  await vi.runAllTimersAsync()
  vi.useRealTimers()
})

describe('ReviewActions', () => {
  it('an empty required note shows the error and starts nothing', async () => {
    const { fetcher } = setup()
    press('Ask for changes')
    await settle(0)
    const note = screen.getByRole('textbox', { name: /Note to the owner/ })
    expect(screen.getByText('Write a note for the owner.')).toBeInTheDocument()
    expect(note).toHaveAttribute('aria-invalid', 'true')
    expect(note).toHaveFocus()
    expect(document.querySelector('[data-pending-line]')).toBeNull()
    await settle(6000)
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('approve starts one pending item with the body of the spec', async () => {
    const { fetcher, pane } = setup()
    press('Approve and publish')
    expect(pendingRow(1)).toHaveAttribute('aria-busy', 'true')
    expect(within(pendingRow(1)).getByText('Approving. Email in 5 s')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Approve and publish' })).toBeNull()
    expect(fetcher).not.toHaveBeenCalled()
    await settle(5000)
    expect(fetcher).toHaveBeenCalledTimes(1)
    const [url, init] = fetcher.mock.calls[0]!
    expect(url).toBe('/api/articles/1/review')
    expect(JSON.parse(init.body)).toEqual({
      to: 'approved',
      note: null,
      tier: 'public',
      updatedAt: pane.updatedAt,
    })
  })

  it('focus moves to the next row that is not pending, and its pane shows', async () => {
    const { browser } = setup()
    press('Approve and publish')
    expect(link(2)).toHaveFocus()
    expect(browser.visits.at(-1)?.href).toBe('/en/spaces/review/articles/2')
  })

  it('a focus request survives the page mounting again, and waits for the route it names', async () => {
    setup()
    press('Approve and publish')
    expect(link(2)).toHaveFocus()
    cleanup()
    renderInPortal(<Harness />)
    expect(link(2)).not.toHaveFocus()
    cleanup()
    window.history.pushState(null, '', '/en/spaces/review/articles/2')
    renderInPortal(<Harness />)
    expect(link(2)).toHaveFocus()
  })

  it('Undo restores the note and the selects as the form saved them, and focuses the row', async () => {
    const view = setup()
    fireEvent.change(screen.getByRole('textbox', { name: /Note to the owner/ }), {
      target: { value: 'Looks good' },
    })
    const tier = screen.getByRole('combobox', { name: 'Publish as' })
    fireEvent.keyDown(tier, { key: 'ArrowDown' })
    await settle(0)
    fireEvent.click(screen.getByRole('option', { name: 'Community' }))
    await settle(0)
    expect(screen.getByRole('combobox', { name: 'Publish as' })).toHaveTextContent('Community')
    press('Approve and publish')
    fireEvent.click(within(pendingRow(1)).getByRole('button', { name: 'Undo' }))
    await settle(0)
    expect(pendingRow(1)).not.toHaveAttribute('aria-busy')
    window.history.pushState(null, '', '/en/spaces/review/articles/1')
    cleanup()
    renderInPortal(<Harness pane={view.pane} paneKey="b" />)
    expect(link(1)).toHaveFocus()
    expect(draftOf(draftId('review:articles:1', view.pane.updatedAt))).toMatchObject({
      note: 'Looks good',
      tier: 'community',
    })
    expect(screen.getByRole('textbox', { name: /Note to the owner/ })).toHaveValue('Looks good')
    expect(screen.getByRole('combobox', { name: 'Publish as' })).toHaveTextContent('Community')
  })

  it('a new copy of the document starts empty, and its untouched Publish as follows what it asks for', () => {
    const first = fresh(article)
    renderInPortal(<Harness pane={first} />)
    fireEvent.change(screen.getByRole('textbox', { name: /Note to the owner/ }), {
      target: { value: 'An old note' },
    })
    expect(screen.getByRole('combobox', { name: 'Publish as' })).toHaveTextContent('Public')
    cleanup()
    renderInPortal(<Harness pane={{ ...fresh(article), requestedTier: 'community' }} />)
    expect(screen.getByRole('textbox', { name: /Note to the owner/ })).toHaveValue('')
    expect(screen.getByRole('combobox', { name: 'Publish as' })).toHaveTextContent('Community')
  })

  it('409 shows the changed toast and the row is normal again', async () => {
    const { browser } = setup(async () => Response.json({ error: 'stale' }, { status: 409 }))
    press('Approve and publish')
    await settle(5000)
    expect(screen.getByText('This changed while you reviewed it.')).toBeInTheDocument()
    expect(pendingRow(1)).not.toHaveAttribute('aria-busy')
    expect(browser.visits.at(-1)?.href).toBe('/en/spaces/review/articles/1')
    expect(screen.getByRole('button', { name: 'Approve and publish' })).toBeInTheDocument()
  })

  it('400 puts the error under the field', async () => {
    const pane = fresh(course)
    saveDraft(draftId('review:courses:1', pane.updatedAt), { note: '', tier: 'public', cycle: '4' })
    setup(
      async () => Response.json({ error: 'No such cycle.', field: 'cycle' }, { status: 400 }),
      pane,
    )
    press(/Approve and publish/)
    await settle(5000)
    expect(screen.getByText('No such cycle.')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Cycle' })).toHaveAttribute('aria-invalid', 'true')
    expect(pendingRow(1, 'courses')).not.toHaveAttribute('aria-busy')
  })

  it('a cycle with no registration says why, under Cycle', async () => {
    const pane = fresh(course)
    saveDraft(draftId('review:courses:1', pane.updatedAt), { note: '', tier: 'public', cycle: '4' })
    const { fetcher } = setup(
      async () =>
        Response.json(
          {
            error: 'Set up registration on the cycle before publishing.',
            field: 'registration.mode',
          },
          { status: 400 },
        ),
      pane,
    )
    press(/Approve and publish/)
    await settle(5000)
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(
      screen.getByText('Set up registration on this cycle before publishing.'),
    ).toBeInTheDocument()
    const cycle = screen.getByRole('combobox', { name: 'Cycle' })
    expect(cycle).toHaveAttribute('aria-invalid', 'true')
    expect(cycle).toHaveFocus()
    expect(screen.queryByText('The server did not accept this decision.')).toBeNull()
  })

  it("another refusal shows the server's own words, and a refusal of an older copy shows nothing", async () => {
    const pane = fresh(article)
    setup(
      async () =>
        Response.json({ error: 'The title cannot be empty.', field: 'title' }, { status: 400 }),
      pane,
    )
    press('Approve and publish')
    await settle(5000)
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The server did not accept this decision: The title cannot be empty.',
    )
    cleanup()
    renderInPortal(<Harness pane={fresh(article)} paneKey="newer" />)
    expect(screen.queryByText(/The server did not accept this decision/)).toBeNull()
  })

  it('failure shows Not saved with Try again and Undo', async () => {
    const { fetcher } = setup(async () => new Response('no', { status: 500 }))
    press('Approve and publish')
    await settle(5000)
    const line = within(pendingRow(1))
    expect(line.getByText('Not saved.')).toBeInTheDocument()
    expect(line.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    expect(line.getByRole('button', { name: 'Undo' })).toBeInTheDocument()
    expect(screen.getAllByText('Not saved.').length).toBeGreaterThan(1)
    fireEvent.click(line.getByRole('button', { name: 'Try again' }))
    await settle(0)
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('a 403 shows Reload the page and sign in again with Undo only', async () => {
    setup(async () => new Response('no', { status: 403 }))
    press('Approve and publish')
    await settle(5000)
    const line = within(pendingRow(1))
    expect(line.getByText('Not saved. Reload the page and sign in again.')).toBeInTheDocument()
    expect(line.queryByRole('button', { name: 'Try again' })).toBeNull()
    expect(line.getByRole('button', { name: 'Undo' })).toBeInTheDocument()
  })

  it('a focused pending row shows Paused. Email waits. and its ring name ends Timer paused', async () => {
    setup()
    press('Approve and publish')
    const ring = pendingRow(1).querySelector<HTMLButtonElement>('[data-undo-ms]')!
    act(() => ring.focus())
    expect(within(pendingRow(1)).getByText('Paused. Email waits.')).toBeInTheDocument()
    expect(ring.getAttribute('aria-label')).toMatch(/Timer paused\.$/)
  })

  it('6 left is announced 500 ms after the toast and counts only rows that are not pending', async () => {
    setup()
    const live = () => document.querySelector('[data-portal-live]')!.textContent
    press('Approve and publish')
    await settle(499)
    expect(live()).toBe('')
    await settle(100)
    expect(live()).toBe('2 left.')
  })

  it('the new fellows are named in text that wraps, which the button points to', () => {
    setup(undefined, fresh(course))
    const button = screen.getByRole('button', { name: 'Approve and publish' })
    expect(screen.getByText('Approving makes Mona fellows.')).toBeInTheDocument()
    expect(button).toHaveAccessibleDescription('Approving makes Mona fellows.')
  })

  it('a course approval needs a cycle: the error shows and focus goes to it', async () => {
    const { fetcher } = setup(undefined, fresh(course))
    press(/Approve and publish/)
    await settle(0)
    expect(screen.getByText('Choose a cycle.')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Cycle' })).toHaveFocus()
    await settle(6000)
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('a removal request offers Remove from the site and Keep it published, which needs a note', async () => {
    const { fetcher } = setup(undefined, fresh({ ...article, asked: 'removal' }))
    expect(screen.queryByRole('button', { name: 'Approve and publish' })).toBeNull()
    expect(screen.queryByRole('combobox')).toBeNull()
    press('Keep it published')
    await settle(0)
    expect(screen.getByText('Write a note for the owner.')).toBeInTheDocument()
    press('Remove from the site')
    await settle(5000)
    expect(JSON.parse(fetcher.mock.calls[0]![1].body)).toMatchObject({ to: 'draft' })
  })
})
