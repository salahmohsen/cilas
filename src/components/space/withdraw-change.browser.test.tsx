import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'

import '../arc/foundation.css'
import '../../app/(frontend)/skin.css'
import { renderWithIntl } from '../../../testing/intl.test-utils'
import { WithdrawChange } from './withdraw-change'

afterEach(() => cleanup())

const show = () => {
  const onWithdraw = vi.fn()
  renderWithIntl(<WithdrawChange onWithdraw={onWithdraw} />)
  const button = screen.getByRole('button', { name: 'Hold to withdraw this change' })
  button.focus()
  return { onWithdraw, button }
}

describe('withdrawing a waiting change', () => {
  it('asks on Enter, and Escape keeps the change and returns focus', async () => {
    const { onWithdraw, button } = show()
    await userEvent.keyboard('{Enter}')
    await screen.findByRole('dialog', {}, { timeout: 15_000 })
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(button).toHaveFocus(), { timeout: 15_000 })
    expect(onWithdraw).not.toHaveBeenCalled()
  })

  it('withdraws once when the dialog is confirmed', async () => {
    const { onWithdraw } = show()
    await userEvent.keyboard('{Enter}')
    const dialog = await screen.findByRole('dialog', {}, { timeout: 15_000 })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Withdraw' }))
    expect(onWithdraw).toHaveBeenCalledTimes(1)
  })

  it('withdraws once when Space is held to the end, with no dialog', async () => {
    const { onWithdraw } = show()
    await userEvent.keyboard('[Space>]')
    await waitFor(() => expect(onWithdraw).toHaveBeenCalledTimes(1), { timeout: 5_000 })
    await userEvent.keyboard('[/Space]')
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
