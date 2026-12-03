import { act, cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import ar from '../../../messages/ar.json'
import en from '../../../messages/en.json'
import type { Locale } from '@/i18n/routing'

import { renderInbox } from './one-inbox.test-utils'
import type { InboxData } from './types'

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
})
afterEach(async () => {
  await vi.advanceTimersByTimeAsync(2000)
  cleanup()
  await vi.advanceTimersByTimeAsync(2000)
  vi.useRealTimers()
  window.localStorage.clear()
})

const DOCUMENT = 150

const closedRound = (data: InboxData) =>
  ({
    ...data,
    threads: Object.fromEntries(
      Object.entries(data.threads).map(([key, thread]) => [
        key,
        thread.documentId === DOCUMENT
          ? {
              ...thread,
              decision: {
                ...thread.decision,
                canDecide: false,
                canSend: false,
                canWithdraw: false,
                canAssignReviewers: false,
                canInitialApprove: false,
                canWriteInternalNote: false,
                copy: null,
              },
            }
          : thread,
      ]),
    ),
  }) satisfies InboxData

const openClosedRound = async (locale: Locale) => {
  await renderInbox({ locale, shape: closedRound })
  const options = screen.getAllByRole('option')
  fireEvent.click(options.find((option) => option.dataset.value?.endsWith(`:${DOCUMENT}`))!)
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0)
  })
}

describe('a thread the viewer only reads', () => {
  it.each([
    ['en', en],
    ['ar', ar],
  ] as const)(
    'in %s, shows the read-only note in place of the message box',
    async (locale, messages) => {
      await openClosedRound(locale)
      expect(screen.queryByRole('textbox')).toBeNull()
      expect(screen.getByRole('note')).toHaveTextContent(messages.Portal.oneInbox.composer.readOnly)
    },
  )

  it('keeps the message box for a viewer who writes', async () => {
    await renderInbox({ locale: 'en' })
    const options = screen.getAllByRole('option')
    fireEvent.click(options.find((option) => option.dataset.value?.endsWith(`:${DOCUMENT}`))!)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(screen.getByRole('textbox', { name: /^Message to / })).toBeInTheDocument()
    expect(screen.queryByText(en.Portal.oneInbox.composer.readOnly)).toBeNull()
  })
})
