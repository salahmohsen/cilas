import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'

import '../../app/(frontend)/styles.css'
import '../../components/arc/foundation.css'
import '../theme/tokens.css'
import type { Locale } from '@/i18n/routing'

import { renderWithIntl } from '../../../testing/intl.test-utils'
import { sessionRequestsInbox } from './session-requests.fixture'
import { SessionRequestPane } from './session-request-pane'
import type { SessionRequest, SessionsRow } from './types'
import type { EventText } from './use-event-text'

afterEach(() => {
  cleanup()
  document.documentElement.removeAttribute('dir')
})

const text = { day: (at: string) => at.slice(0, 10) } as EventText

function Host({ row }: { row: SessionsRow }) {
  const [decided, setDecided] = useState<Pick<SessionRequest, 'state' | 'note'>>()
  return (
    <div style={{ display: 'flex', flexDirection: 'column', blockSize: '100dvh' }}>
      <SessionRequestPane
        row={{ ...row, request: { ...row.request, ...decided } }}
        title="Session changes"
        text={text}
        decisions={{
          decide: (_key, state, note) => setDecided({ state, note }),
          undo: () => setDecided(undefined),
        }}
      />
    </div>
  )
}

const show = async (at: 0 | 1, { locale = 'en' as Locale, width = 900 } = {}) => {
  await page.viewport(width, 800)
  document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr'
  const data = sessionRequestsInbox(locale, new Date('2026-12-06T10:00:00Z'))
  renderWithIntl(<Host row={data.rows[at] as SessionsRow} />, { locale })
}

const button = (name: string) => screen.getByRole('button', { name })

describe('a session request', () => {
  it('approves from the keyboard, then Undo gives focus back to Approve', async () => {
    await show(0)
    button('Approve').focus()
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(button('Undo')).toHaveFocus())
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(button('Approve')).toHaveFocus())
  })

  it('returns focus to Decline when the note dialog closes on Escape', async () => {
    await show(0)
    button('Decline').focus()
    await userEvent.keyboard('{Enter}')
    await screen.findByRole('dialog', {}, { timeout: 15_000 })
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(button('Decline')).toHaveFocus(), { timeout: 15_000 })
  })

  it('turns Approve off while a session changed after the request, and says why', async () => {
    await show(1)
    expect(button('Approve')).toBeDisabled()
    expect(button('Approve')).toHaveAccessibleDescription(/Approve is off/)
    expect(button('Decline')).toBeEnabled()
    expect(screen.getAllByRole('listitem').length).toBeGreaterThanOrEqual(30)
  })

  it.each(['en', 'ar'] as const)('fits a phone in %s, with Before first', async (locale) => {
    await show(0, { locale, width: 390 })
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(390)
    const entry = screen.getAllByRole('listitem')[0]!
    const side = (which: string) =>
      entry.querySelector(`[data-side="${which}"]`)!.getBoundingClientRect()
    expect(side('before').top).toBeLessThan(side('after').top)
    expect(within(entry).getByRole('heading', { level: 3 })).toBeVisible()
  })

  it('puts Before on the right of After in Arabic', async () => {
    await show(0, { locale: 'ar' })
    const entry = screen.getAllByRole('listitem')[0]!
    const side = (which: string) =>
      entry.querySelector(`[data-side="${which}"]`)!.getBoundingClientRect()
    expect(side('before').left).toBeGreaterThan(side('after').left)
  })
})
