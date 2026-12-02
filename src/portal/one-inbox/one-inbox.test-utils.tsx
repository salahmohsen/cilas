import { act, render } from '@testing-library/react'
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime'
import { SearchParamsContext } from 'next/dist/shared/lib/hooks-client-context.shared-runtime'
import type { ComponentProps, ReactNode } from 'react'

import { ToastStackProvider } from '@/components/arc/toast-stack/toast-stack'
import { isRtl, type Locale } from '@/i18n/routing'
import type { ClientNotificationEvent, ClientThreadEvent } from '@/lib/realtime/events'
import { PendingProvider } from '@/portal/pending/pending-provider'

import { createBrowserRouter } from '../../../testing/browser-navigation.test-utils'
import { IntlProvider } from '../../../testing/intl.test-utils'
import { createFixtureSource, type FixtureScenario } from './fixture-source'
import { OneInbox } from './one-inbox'
import type { InboxData, Side } from './types'

// jsdom has no layout and no IntersectionObserver, which the Arc timeline uses: nothing comes
// into view. A browser keeps its own.
globalThis.IntersectionObserver ??= class implements IntersectionObserver {
  readonly root = null
  readonly rootMargin = '0px'
  readonly scrollMargin = '0px'
  readonly thresholds = [0]
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return []
  }
}

// jsdom has no layout and no ResizeObserver, which the Arc menu uses: nothing changes size.
globalThis.ResizeObserver ??= class implements ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

// jsdom has no media queries, which the note dialog asks to become a sheet. `phone` answers.
let phoneScreen = false
globalThis.matchMedia ??= (query: string) =>
  Object.assign(new EventTarget(), {
    matches: phoneScreen && query.includes('max-width'),
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
  }) as MediaQueryList

/**
 * The tab's notifications stream, played by the test: no request leaves the
 * page, and `stream` sends what the server would.
 */
class TestEventSource extends EventTarget {
  static readonly CONNECTING = 0
  static readonly OPEN = 1
  static readonly CLOSED = 2
  static open = new Set<TestEventSource>()
  readyState = TestEventSource.OPEN
  constructor(readonly url: string) {
    super()
    TestEventSource.open.add(this)
  }
  close() {
    this.readyState = TestEventSource.CLOSED
    TestEventSource.open.delete(this)
  }
}
globalThis.EventSource = TestEventSource as unknown as typeof EventSource

const each = (event: () => Event) => {
  for (const source of TestEventSource.open) source.dispatchEvent(event())
}

export const stream = {
  /** A `thread` event, as the stream route writes it. */
  thread: (event: ClientThreadEvent) =>
    act(() => each(() => new MessageEvent('thread', { data: JSON.stringify(event) }))),
  /** A `notification` event, as the stream route writes it. */
  note: (event: ClientNotificationEvent) =>
    act(() => each(() => new MessageEvent('notification', { data: JSON.stringify(event) }))),
  /** The stream opens: the second time, after a gap. */
  open: () => act(() => each(() => new Event('open'))),
}

/** One request the Inbox made. */
export type Write = { url: string; body: Record<string, unknown> }

/** A server that takes every write: a message answers with its saved row. */
const accepts = async ({ url, body }: Write) =>
  url.startsWith('/api/portal/thread-since')
    ? Response.json({ events: [] })
    : Response.json({ doc: { id: 9001, at: new Date().toISOString(), body: body.body } })

/**
 * The whole Inbox on its sample data, as the route renders it: inside the pending
 * provider, with the server and the owner action played by the test.
 */
export const renderInbox = async ({
  locale = 'en',
  side = 'admin',
  scenario = 'normal',
  width,
  undoMs = 5000,
  frame = (inbox) => (
    <main
      style={{ display: 'flex', flexDirection: 'column', blockSize: '100dvh', inlineSize: width }}
    >
      {inbox}
    </main>
  ),
  reply = accepts,
  act = async () => ({ ok: true }),
  item,
  phone = false,
}: {
  locale?: Locale
  side?: Side
  scenario?: FixtureScenario
  /** The room the Inbox gets, in px. */
  width?: number
  /** The undo window: the production one, whatever the test shell sets. */
  undoMs?: number
  /** What stands around the Inbox. */
  frame?: (inbox: ReactNode) => ReactNode
  /** What the server answers to each write. */
  reply?: (write: Write) => Promise<Response>
  /** The `ownerMoveAction` server action. */
  act?: ComponentProps<typeof OneInbox>['act']
  /** The `?item=` of the address the page opens with. */
  item?: string
  /** A phone-sized screen, for what asks the screen and not the room of the Inbox. */
  phone?: boolean
} = {}) => {
  phoneScreen = phone
  // The Inbox writes the open item in the address: each test starts from the plain one.
  window.history.replaceState(null, '', item ? `?item=${item}` : window.location.pathname)
  const data = await createFixtureSource({ locale, side, scenario, now: new Date() }).load()
  const router = createBrowserRouter()
  const writes: Write[] = []
  const fetcher: typeof fetch = (url, init) => {
    const write = { url: String(url), body: init?.body ? JSON.parse(String(init.body)) : {} }
    writes.push(write)
    return reply(write)
  }
  let search = new URLSearchParams(item ? { item } : {})
  const tree = (shown: InboxData) => (
    <AppRouterContext.Provider value={router.router}>
      <SearchParamsContext.Provider value={search}>
        <IntlProvider locale={locale}>
          <ToastStackProvider>
            <PendingProvider undoMs={undoMs} fetcher={fetcher}>
              <div dir={isRtl(locale) ? 'rtl' : 'ltr'} lang={locale}>
                {frame(<OneInbox data={shown} act={act} fetcher={fetcher} />)}
              </div>
            </PendingProvider>
          </ToastStackProvider>
        </IntlProvider>
      </SearchParamsContext.Provider>
    </AppRouterContext.Provider>
  )
  const view = render(tree(data))
  let current = data
  return {
    ...view,
    data,
    router,
    writes,
    /** The page loads again, as after a write: the same Inbox gets new data. */
    reload: (next: InboxData) => view.rerender(tree((current = next))),
    /** A link to `?item=` is followed while the Inbox is open. */
    follow: (next: string) => {
      search = new URLSearchParams({ item: next })
      view.rerender(tree(current))
    },
  }
}
