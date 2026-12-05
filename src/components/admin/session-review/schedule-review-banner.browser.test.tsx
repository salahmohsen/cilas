import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'

import type { ScheduleReview } from '@/lib/calendar-items'

import '../../arc/foundation.css'
import { ScheduleReviewBanner } from './schedule-review-banner'

afterEach(() => cleanup())

const text = {
  message: 'The message',
  openRequest: 'Open the request',
  withdrawAll: 'Withdraw all',
  question: 'Withdraw every change?',
  keep: 'Keep them',
  close: 'Close',
}

const show = (review: ScheduleReview) => {
  const onWithdrawAll = vi.fn()
  const returnFocus = vi.fn()
  render(
    <ScheduleReviewBanner
      review={review}
      text={text}
      onWithdrawAll={onWithdrawAll}
      returnFocus={returnFocus}
    />,
  )
  return { onWithdrawAll, returnFocus }
}

const button = (name: string) => screen.getByRole('button', { name })
const asks = async () => {
  button('Withdraw all').focus()
  await userEvent.keyboard('{Enter}')
  return screen.findByRole('dialog', {}, { timeout: 15_000 })
}

describe('the banner of a finished course', () => {
  it('offers nothing before anything waits', () => {
    show({ state: 'finished' })
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('gives an admin the way to the request, and no withdraw', () => {
    show({ state: 'admin', href: '/en/tower/inbox?item=sessions:1' })
    expect(screen.getByRole('link', { name: 'Open the request' })).toHaveAttribute(
      'href',
      '/en/tower/inbox?item=sessions:1',
    )
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('asks before it withdraws all, and Escape keeps the changes', async () => {
    const { onWithdrawAll } = show({ state: 'waiting' })
    await asks()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(button('Withdraw all')).toHaveFocus(), { timeout: 15_000 })
    expect(onWithdrawAll).not.toHaveBeenCalled()
  })

  it('withdraws all once when confirmed, and hands focus to the host', async () => {
    const { onWithdrawAll, returnFocus } = show({ state: 'waiting' })
    const dialog = await asks()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Withdraw all' }))
    await waitFor(() => expect(returnFocus).toHaveBeenCalled(), { timeout: 15_000 })
    expect(onWithdrawAll).toHaveBeenCalledTimes(1)
  })
})
