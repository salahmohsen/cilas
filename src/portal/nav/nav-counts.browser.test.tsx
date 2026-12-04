import { act, cleanup, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse, sse } from 'msw'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ClientNotificationEvent } from '@/lib/realtime/events'
import { RefreshOnWork } from '@/portal/needs/refresh-on-work'
import { workChanged } from '@/portal/needs/own-work'

import { mockNetwork } from '../../../testing/msw-browser.test-utils'

import { IntlProvider } from '../../../testing/intl.test-utils'
import { renderWithBrowserNavigation } from '../../../testing/browser-navigation.test-utils'
import { NavCountChip, NavCountsProvider, NavCountSpoken, useNavCount } from './nav-counts'
import type { PortalNavItem } from './portal-nav'

type Message = { event: 'notification' | 'resync' | 'thread'; data: string }
const open: { send: (message: Message) => void; close: () => void }[] = []
let countRequests = 0
let countsResponse: () => Response | Promise<Response> = () =>
  HttpResponse.json({ total: countRequests, by: {}, inbox: countRequests })

mockNetwork(
  sse<{ notification: string; resync: string; thread: string }>(
    '/api/notifications/stream',
    ({ client }) => {
      open.push({ send: (message) => client.send(message), close: () => client.close() })
    },
  ),
  http.get('/api/portal/counts', () => {
    countRequests++
    return countsResponse()
  }),
)

function Count({ itemKey = 'inbox' }: { itemKey?: PortalNavItem['key'] }) {
  return <output aria-label={itemKey}>{String(useNavCount(itemKey))}</output>
}

afterEach(() => {
  cleanup()
  open.length = 0
  countRequests = 0
  countsResponse = () => HttpResponse.json({ total: countRequests, by: {}, inbox: countRequests })
})

const mount = async (children?: ReactNode) => {
  const view = renderWithBrowserNavigation(
    <NavCountsProvider>
      <Count />
      <Count itemKey="articles" />
      <Count itemKey="courses" />
      <Count itemKey="applicants" />
      <Count itemKey="home" />
      {children}
    </NavCountsProvider>,
  )
  await waitFor(() => expect(open).toHaveLength(1))
  await waitFor(() => expect(countRequests).toBe(1))
  return view
}

const countOf = (itemKey: PortalNavItem['key']) =>
  screen.getByRole('status', { name: itemKey }).textContent
const refreshes = () => countRequests - 1

const created = (kind: string) =>
  ({
    op: 'created',
    id: 1,
    doc: { id: 1, kind, title: 't', createdAt: '2026-01-01T00:00:00.000Z' },
  }) satisfies ClientNotificationEvent
const send = (event: ClientNotificationEvent) =>
  act(() => open[0]!.send({ event: 'notification', data: JSON.stringify(event) }))
const wait = (ms: number) => act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)))

const QUIET = 1_000
const MARGIN = 250

describe('NavCountsProvider work refresh', () => {
  it("the reader's own decision refreshes once after 1 s, with no event from the server", async () => {
    await mount()
    workChanged()
    workChanged()
    await wait(QUIET - 3 * MARGIN)
    expect(refreshes()).toBe(0)
    await wait(4 * MARGIN)
    expect(refreshes()).toBe(1)
  })

  it('a submitted event refreshes once after 1 s', async () => {
    const view = await mount()
    await send(created('submitted'))
    await wait(QUIET - 3 * MARGIN)
    expect(refreshes()).toBe(0)
    await wait(4 * MARGIN)
    expect(refreshes()).toBe(1)
    await waitFor(() => expect(countOf('inbox')).toBe('2'))
    expect(view.browser.refreshes).toBe(0)
    await wait(QUIET + MARGIN)
    expect(refreshes()).toBe(1)
  })

  it('three events in 1 s refresh once', async () => {
    await mount()
    await send(created('submitted'))
    await wait(MARGIN)
    await send(created('approved'))
    await wait(MARGIN)
    await send(created('changes_requested'))
    await wait(QUIET + 2 * MARGIN)
    expect(refreshes()).toBe(1)
  })

  it.each([
    ['a read mark', { ...created('submitted'), op: 'updated' as const }],
    ['a dismissal', { ...created('submitted'), op: 'deleted' as const }],
    ['a comment', created('comment')],
    ['an unknown kind', created('not-a-kind')],
  ])('%s refreshes the nav counts, for the unread dot, and not the page', async (_what, event) => {
    const view = await mount(<RefreshOnWork />)
    await send(event)
    await wait(QUIET + 2 * MARGIN)
    expect(refreshes()).toBe(1)
    expect(view.browser.refreshes).toBe(0)
  })

  it('an event with no doc refreshes', async () => {
    await mount()
    await send({ op: 'created', id: 9 })
    await wait(QUIET + 2 * MARGIN)
    expect(refreshes()).toBe(1)
  })

  it('a review thread event of another tab refreshes the Inbox count', async () => {
    await mount()
    await act(async () =>
      open[0]!.send({
        event: 'thread',
        data: JSON.stringify({ collection: 'articles', document: 1, self: false }),
      }),
    )
    await wait(QUIET + 2 * MARGIN)
    expect(refreshes()).toBe(1)
    await waitFor(() => expect(countOf('inbox')).toBe('2'))
  })

  it('a sync refreshes', async () => {
    await mount()
    await act(async () => open[0]!.send({ event: 'resync', data: '' }))
    await wait(QUIET + 2 * MARGIN)
    expect(refreshes()).toBe(1)
  })

  it('unmount cancels a pending refresh', async () => {
    const view = await mount()
    await send(created('submitted'))
    await wait(MARGIN)
    view.unmount()
    await wait(QUIET + 2 * MARGIN)
    expect(refreshes()).toBe(0)
  })
})

describe('the Inbox nav item', () => {
  const item = () => screen.getByRole('link')
  const mountItem = () =>
    mount(
      <IntlProvider>
        <a href="#inbox">
          <span className="sr-only">
            Inbox
            <NavCountSpoken itemKey="inbox" />
          </span>
          <NavCountChip itemKey="inbox" />
        </a>
      </IntlProvider>,
    )
  const answer = (inbox: number | null, inboxUpdatesUnread: boolean) => () =>
    HttpResponse.json({ total: 0, by: {}, inbox, inboxUpdatesUnread })

  it.each([
    { inbox: 2, unread: true, name: 'Inbox, 2 tasks', shown: '2', dot: false },
    { inbox: 0, unread: true, name: 'Inbox, unread updates', shown: '', dot: true },
    { inbox: null, unread: true, name: 'Inbox, unread updates', shown: '', dot: true },
    { inbox: 0, unread: false, name: 'Inbox', shown: '', dot: false },
  ])(
    'is named "$name" for inbox $inbox and unread updates $unread',
    async ({ inbox, unread, name, shown, dot }) => {
      countsResponse = answer(inbox, unread)
      await mountItem()
      await waitFor(() => expect(item()).toHaveAccessibleName(name))
      const chip = item().querySelector('[aria-hidden="true"]')!
      expect(chip.textContent).toBe(shown)
      expect(chip.hasAttribute('data-nav-dot')).toBe(dot)
    },
  )

  it('shows the dot when an update arrives and clears it when it is read, with no reload', async () => {
    countsResponse = answer(0, false)
    await mountItem()
    await waitFor(() => expect(item()).toHaveAccessibleName('Inbox'))
    countsResponse = answer(0, true)
    await send(created('comment'))
    await waitFor(() => expect(item()).toHaveAccessibleName('Inbox, unread updates'), {
      timeout: QUIET + 4 * MARGIN,
    })
    countsResponse = answer(0, false)
    await send({ ...created('comment'), op: 'updated' })
    await waitFor(() => expect(item()).toHaveAccessibleName('Inbox'), {
      timeout: QUIET + 4 * MARGIN,
    })
  })
})

describe('NavCountsProvider request lifecycle', () => {
  it.each([
    { inbox: 5, by: {}, expected: ['5', 'null', 'null', 'null'] },
    { inbox: 3, by: { ownArticles: 2, ownCourses: 1 }, expected: ['3', '2', '1', 'null'] },
    { inbox: 4, by: { reviewQueue: 3, applicants: 1 }, expected: ['4', 'null', 'null', '1'] },
    { inbox: null, by: { ownArticles: null }, expected: ['null', 'null', 'null', 'null'] },
  ])(
    'maps the Inbox count and the reader’s own sources to items ($inbox)',
    async ({ inbox, by, expected }) => {
      let settle!: () => void
      const pending = new Promise<void>((resolve) => {
        settle = resolve
      })
      countsResponse = async () => {
        await pending
        return HttpResponse.json({ total: 9, by, inbox })
      }
      await mount()
      await act(async () => settle())
      await waitFor(() => {
        expect(countOf('inbox')).toBe(expected[0])
        expect(countOf('articles')).toBe(expected[1])
        expect(countOf('courses')).toBe(expected[2])
        expect(countOf('applicants')).toBe(expected[3])
      })
      expect(countOf('home')).toBe('null')
    },
  )

  it('spaces focus reads for nav counts and Inbox rows 30 seconds apart', async () => {
    const view = await mount(<RefreshOnWork />)
    await waitFor(() => expect(countOf('inbox')).toBe('1'))
    const focus = () => window.dispatchEvent(new Event('focus'))
    vi.useFakeTimers({ toFake: ['performance'] })
    const fetch = vi.spyOn(window, 'fetch')
    try {
      focus()
      await waitFor(() => expect(countOf('inbox')).toBe('2'))
      expect(view.browser.refreshes).toBe(1)

      vi.advanceTimersByTime(29_999)
      focus()
      expect(fetch).toHaveBeenCalledTimes(1)
      expect(view.browser.refreshes).toBe(1)

      await send(created('submitted'))
      await waitFor(() => expect(countOf('inbox')).toBe('3'), { timeout: QUIET + 4 * MARGIN })
      await waitFor(() => expect(view.browser.refreshes).toBe(2))
      focus()
      expect(fetch).toHaveBeenCalledTimes(2)
      expect(view.browser.refreshes).toBe(2)

      vi.advanceTimersByTime(1)
      focus()
      await waitFor(() => expect(countOf('inbox')).toBe('4'))
      expect(view.browser.refreshes).toBe(3)

      view.unmount()
      vi.advanceTimersByTime(30_000)
      focus()
      expect(view.browser.refreshes).toBe(3)
    } finally {
      fetch.mockRestore()
      vi.useRealTimers()
    }
  })

  it('clears a loaded count after an error on focus', async () => {
    await mount()
    await waitFor(() => expect(countOf('inbox')).toBe('1'))
    countsResponse = () => new HttpResponse(null, { status: 500 })
    window.dispatchEvent(new Event('focus'))
    await waitFor(() => expect(countOf('inbox')).toBe('null'))
    expect(countRequests).toBe(2)
  })

  it('coalesces work while a request is pending and skips overlapping focus reads', async () => {
    let settle!: (response: Response) => void
    const pending = new Promise<Response>((resolve) => {
      settle = resolve
    })
    countsResponse = () =>
      countRequests === 1 ? pending : HttpResponse.json({ total: 4, by: {}, inbox: 4 })
    await mount()
    window.dispatchEvent(new Event('focus'))
    await send(created('submitted'))
    await wait(QUIET + MARGIN)
    expect(countRequests).toBe(1)
    expect(countOf('inbox')).toBe('null')
    await act(async () => settle(HttpResponse.json({ total: 3, by: {}, inbox: 3 })))
    await waitFor(() => expect(countOf('inbox')).toBe('4'))
    expect(countRequests).toBe(2)
  })

  it('aborts the browser fetch on unmount', async () => {
    let settle!: (response: Response) => void
    const pending = new Promise<Response>((resolve) => {
      settle = resolve
    })
    countsResponse = () => pending
    const fetch = vi.spyOn(window, 'fetch')
    try {
      const view = await mount()
      const call = fetch.mock.calls.find(([input]) => input === '/api/portal/counts')
      const signal = call?.[1]?.signal
      expect(signal?.aborted).toBe(false)
      view.unmount()
      expect(signal?.aborted).toBe(true)
    } finally {
      fetch.mockRestore()
      settle(HttpResponse.json({ total: 1, by: {}, inbox: 1 }))
    }
  })
})
