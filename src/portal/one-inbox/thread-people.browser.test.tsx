import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'

import './thread-people-dialog'
import { renderInbox, reviewer, withReviewers } from './one-inbox.test-utils'

afterEach(() => {
  cleanup()
  window.localStorage.clear()
})

const SIX = ['Mona', 'Omar', 'Hana', 'Nada', 'Tarek', 'Sami'].map((name, index) =>
  reviewer(name, 40 + index),
)

describe.each([
  ['a desktop', 1440, 1168],
  ['a phone', 390, 390],
])('the people of a thread on %s', (_, window_, room) => {
  it('opens a card from the keyboard, and everyone from the count, with focus back after', async () => {
    await page.viewport(window_, 800)
    const view = await renderInbox({ width: room })
    await userEvent.click(screen.getByRole('option', { name: /Walking through History/ }))
    view.reload(withReviewers(view.data, 'Walking through History', SIX))

    const faces = await screen.findByRole(
      'group',
      { name: '7 people in this thread' },
      { timeout: 15_000 },
    )
    const count = within(faces).getByRole('button', { name: 'Show 2 more people' })
    const mona = within(faces).getByRole('button', { name: 'Mona' })
    mona.focus()
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}{Tab}')
    await waitFor(() => expect(screen.getByRole('tooltip')).toHaveTextContent('Mona'))
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
    expect(mona).toHaveFocus()

    count.focus()
    await userEvent.keyboard('{Enter}')
    const dialog = await screen.findByRole(
      'dialog',
      { name: 'People in this thread' },
      { timeout: 15_000 },
    )
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(7)
    for (const heading of within(dialog).getAllByRole('heading', { level: 3 })) {
      const row = heading.parentElement!.querySelector('li > div')!
      expect(getComputedStyle(row).paddingInline).toBe('0px')
      expect(
        Math.abs(row.getBoundingClientRect().left - heading.getBoundingClientRect().left),
      ).toBeLessThan(1)
    }
    await userEvent.keyboard('{Escape}')
    await waitFor(
      () => expect(screen.queryByRole('dialog', { name: 'People in this thread' })).toBeNull(),
      { timeout: 15_000 },
    )
    await waitFor(() => expect(count).toHaveFocus())
  })
})
