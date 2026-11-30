import { render } from '@testing-library/react'
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime'
import type { ReactNode } from 'react'

import { ToastStack, ToastStackProvider } from '@/components/arc/toast-stack/toast-stack'
import { LiveRegion } from '@/portal/feedback/announce'
import { PendingProvider } from '@/portal/pending/pending-provider'
import type { AdminReviewRow } from '@/portal/review/review-rows'

import { createBrowserRouter } from './browser-navigation.test-utils'
import { IntlProvider } from './intl.test-utils'

export const row = (id: number, over: Partial<AdminReviewRow> = {}) =>
  ({
    collection: 'articles',
    kind: 'article',
    id,
    key: 'submitted',
    title: { en: `Article ${id}`, ar: null },
    owners: ['Mona'],
    since: '2036-03-01T10:00:00.000Z',
    ...over,
  }) satisfies AdminReviewRow

/** The provider tree the To review parts run in, with the pending store on the caller's clock and fetcher. */
export const renderInPortal = (
  ui: ReactNode,
  options: { fetcher?: typeof fetch; undoMs?: number; locale?: 'en' | 'ar' } = {},
) => {
  const browser = createBrowserRouter()
  const view = render(
    <AppRouterContext.Provider value={browser.router}>
      <IntlProvider locale={options.locale}>
        <ToastStackProvider>
          <PendingProvider
            undoMs={options.undoMs ?? 5000}
            fetcher={options.fetcher ?? (async () => Response.json({ ok: true }))}
          >
            <LiveRegion />
            {ui}
          </PendingProvider>
          <ToastStack label="Notices" />
        </ToastStackProvider>
      </IntlProvider>
    </AppRouterContext.Provider>,
  )
  return { ...view, browser }
}
