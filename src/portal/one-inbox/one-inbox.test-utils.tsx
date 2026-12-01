import { render } from '@testing-library/react'
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime'
import type { ReactNode } from 'react'

import { isRtl, type Locale } from '@/i18n/routing'

import { createBrowserRouter } from '../../../testing/browser-navigation.test-utils'
import { IntlProvider } from '../../../testing/intl.test-utils'
import { createFixtureSource, type FixtureScenario } from './fixture-source'
import { OneInbox } from './one-inbox'
import type { Side } from './types'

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

/** The whole Inbox on its sample data, as the preview route renders it. */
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
} = {}) => {
  const data = await createFixtureSource({ locale, side, scenario, now: new Date() }).load()
  const router = createBrowserRouter()
  const view = render(
    <AppRouterContext.Provider value={router.router}>
      <IntlProvider locale={locale}>
        <div dir={isRtl(locale) ? 'rtl' : 'ltr'} lang={locale}>
          {frame(<OneInbox data={data} undoMs={undoMs} />)}
        </div>
      </IntlProvider>
    </AppRouterContext.Provider>,
  )
  return { ...view, data, router }
}
