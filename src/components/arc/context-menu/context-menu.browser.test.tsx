import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'

import '../foundation.css'
import { ContextMenu } from './context-menu'

afterEach(async () => {
  cleanup()
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
})

const shut = () => waitFor(() => expect(screen.queryByRole('menu')).toBeNull())

describe('ContextMenu', () => {
  const items = [{ label: 'About' }]

  it('opens on a right click on an icon inside its target', async () => {
    render(
      <ContextMenu label="Space menu" items={items}>
        <a href="#space">
          <svg width="40" height="40" data-testid="icon">
            <rect width="40" height="40" />
          </svg>
        </a>
      </ContextMenu>,
    )
    await userEvent.click(screen.getByTestId('icon').firstElementChild!, { button: 'right' })
    expect(await screen.findByRole('menu')).toHaveAccessibleName('Space menu')
    await userEvent.keyboard('{Escape}')
    await shut()
    await waitFor(() => expect(screen.getByRole('link')).toHaveFocus())
  })

  it('gives focus back to the focused element it was asked from, with or without a tabindex', async () => {
    render(
      <ContextMenu label="Space menu" items={items}>
        <input aria-label="Name" />
      </ContextMenu>,
    )
    const input = screen.getByRole('textbox')
    input.focus()
    await userEvent.keyboard('{Shift>}{F10}{/Shift}')
    await screen.findByRole('menu')
    await userEvent.keyboard('{Escape}')
    await shut()
    await waitFor(() => expect(input).toHaveFocus())
  })
})
