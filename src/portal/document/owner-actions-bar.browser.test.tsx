import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'

import '../../components/arc/foundation.css'
import '../../app/(frontend)/skin.css'
import '../theme/tokens.css'
import { ToastStackProvider } from '@/components/arc/toast-stack/toast-stack'
import type { StatusKey } from '@/lib/review-status'

import { IntlProvider } from '../../../testing/intl.test-utils'
import { OwnerActionsBar } from './owner-actions-bar'

afterEach(cleanup)

const widthAt = (key: StatusKey, locale: 'en' | 'ar') => {
  const view = render(
    <IntlProvider locale={locale}>
      <ToastStackProvider>
        <OwnerActionsBar
          collection="articles"
          id={1}
          statusKey={key}
          act={async () => ({ ok: true })}
        />
      </ToastStackProvider>
    </IntlProvider>,
  )
  const width = view.container.querySelector('[data-owner-button]')!.getBoundingClientRect().width
  view.unmount()
  return width
}

describe('OwnerActionsBar layout', () => {
  for (const viewport of [390, 1440])
    for (const locale of ['en', 'ar'] as const)
      it(`Withdraw and Request removal have the same width (${viewport}, ${locale})`, async () => {
        await page.viewport(viewport, 800)
        const withdraw = widthAt('submitted', locale)
        const removal = widthAt('published', locale)
        expect(withdraw).toBeGreaterThan(100)
        expect(withdraw).toBe(removal)
      })
})
