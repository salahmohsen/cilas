import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'

import '../foundation.css'
import { DropdownMenu } from './dropdown-menu'

afterEach(async () => {
  cleanup()
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
})

const item = (name: string) => screen.getByRole('menuitem', { name })
const menus = () => screen.queryAllByRole('menu')

describe.each([
  { dir: 'ltr', open: '{ArrowRight}', back: '{ArrowLeft}' },
  { dir: 'rtl', open: '{ArrowLeft}', back: '{ArrowRight}' },
] as const)('a DropdownMenu submenu ($dir)', ({ dir, open, back }) => {
  const mount = (onPick = vi.fn()) =>
    render(
      <div dir={dir} style={{ display: 'flex', justifyContent: 'center', paddingBlock: 40 }}>
        <DropdownMenu
          label="Actions"
          dir={dir}
          items={[
            { label: 'Course', render: <a href="#course" /> },
            {
              label: 'Study',
              hint: 'Opens a partner.',
              items: [{ label: 'Claude', onSelect: onPick, trailing: '↗' }],
            },
          ]}
        />
      </div>,
    )

  const openMenu = async () => {
    screen.getByRole('button', { name: 'Actions' }).focus()
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(item('Course')).toHaveFocus())
  }

  it('renders a row as the element it is given', async () => {
    mount()
    await openMenu()
    expect(item('Course').tagName).toBe('A')
    expect(item('Course')).toHaveAttribute('href', '#course')
  })

  it('keeps a disabled link row from being a link, so a click goes nowhere', async () => {
    window.history.replaceState(null, '', window.location.pathname)
    render(
      <div dir={dir}>
        <DropdownMenu
          label="Actions"
          dir={dir}
          items={[
            { label: 'Locked', disabled: true, render: <a href="#locked" /> },
            { label: 'Course', render: <a href="#course" /> },
          ]}
        />
      </div>,
    )
    await openMenu()
    expect(item('Locked')).toHaveAttribute('aria-disabled', 'true')
    expect(item('Locked')).not.toHaveAttribute('href')
    item('Locked').click()
    expect(window.location.hash).toBe('')
    expect(item('Course')).toHaveAttribute('href', '#course')
  })

  it('opens by click beside the menu, on the side the direction gives, under its hint', async () => {
    mount()
    await openMenu()
    await userEvent.click(item('Study'))
    await waitFor(() => expect(menus()).toHaveLength(2))
    await waitFor(() => {
      const [parent, child] = menus().map((menu) => menu.getBoundingClientRect())
      if (dir === 'ltr') expect(child!.left).toBeGreaterThanOrEqual(parent!.right - 1)
      else expect(child!.right).toBeLessThanOrEqual(parent!.left + 1)
    })
    expect(menus()[1]).toHaveTextContent('Opens a partner.')
  })

  it('opens and closes with the arrow keys of its direction, and picks a row', async () => {
    const onPick = vi.fn()
    mount(onPick)
    await openMenu()
    await userEvent.keyboard('{ArrowDown}')
    expect(item('Study')).toHaveFocus()
    await userEvent.keyboard(open)
    await waitFor(() => expect(item('Claude')).toHaveFocus())
    await userEvent.keyboard(back)
    await waitFor(() => expect(item('Study')).toHaveFocus())
    await waitFor(() => expect(menus()).toHaveLength(1))
    await userEvent.keyboard(open)
    await waitFor(() => expect(item('Claude')).toHaveFocus())
    await userEvent.keyboard('{Enter}')
    expect(onPick).toHaveBeenCalledOnce()
    await waitFor(() => expect(menus()).toHaveLength(0))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Actions' })).toHaveFocus())
  })

  it('closes both menus with Escape and returns focus to the trigger', async () => {
    mount()
    await openMenu()
    await userEvent.keyboard('{ArrowDown}')
    await userEvent.keyboard(open)
    await waitFor(() => expect(menus()).toHaveLength(2))
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(menus()).toHaveLength(0))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Actions' })).toHaveFocus())
  })
})
