import { render } from '@testing-library/react'
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime'
import type { ComponentProps, ReactNode } from 'react'

import { ToastStackProvider } from '@/components/arc/toast-stack/toast-stack'
import { isRtl, type Locale } from '@/i18n/routing'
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

/** One POST the Inbox made. */
export type Write = { url: string; body: Record<string, unknown> }

/** A server that takes every write: a message answers with its saved row. */
const accepts = async ({ body }: Write) =>
  Response.json({ doc: { id: 9001, at: new Date().toISOString(), body: body.body } })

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
} = {}) => {
  const data = await createFixtureSource({ locale, side, scenario, now: new Date() }).load()
  const router = createBrowserRouter()
  const writes: Write[] = []
  const fetcher: typeof fetch = (url, init) => {
    const write = { url: String(url), body: JSON.parse(String(init?.body)) }
    writes.push(write)
    return reply(write)
  }
  const tree = (shown: InboxData) => (
    <AppRouterContext.Provider value={router.router}>
      <IntlProvider locale={locale}>
        <ToastStackProvider>
          <PendingProvider undoMs={undoMs} fetcher={fetcher}>
            <div dir={isRtl(locale) ? 'rtl' : 'ltr'} lang={locale}>
              {frame(<OneInbox data={shown} act={act} fetcher={fetcher} />)}
            </div>
          </PendingProvider>
        </ToastStackProvider>
      </IntlProvider>
    </AppRouterContext.Provider>
  )
  const view = render(tree(data))
  return {
    ...view,
    data,
    router,
    writes,
    /** The page loads again, as after a write: the same Inbox gets new data. */
    reload: (next: InboxData) => view.rerender(tree(next)),
  }
}
