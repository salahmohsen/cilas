import { render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'

import { useSlashFocus } from '@/lib/use-slash-focus'

function Search() {
  const field = useRef<HTMLInputElement>(null)
  useSlashFocus(field)
  return <input ref={field} aria-label="Search" />
}

const press = async (from: HTMLElement) => {
  from.focus()
  await userEvent.keyboard('/')
}

describe('useSlashFocus', () => {
  it('focuses the search field from the page', async () => {
    render(
      <>
        <button type="button">Elsewhere</button>
        <Search />
      </>,
    )
    await press(screen.getByRole('button', { name: 'Elsewhere' }))
    expect(screen.getByRole('textbox', { name: 'Search' })).toHaveFocus()
  })

  it('leaves the key to another text field', async () => {
    render(
      <>
        <input aria-label="Note" />
        <Search />
      </>,
    )
    const note = screen.getByRole('textbox', { name: 'Note' })
    await press(note)
    expect(note).toHaveFocus()
    expect(note).toHaveValue('/')
  })

  it('leaves the key to an open menu', async () => {
    render(
      <>
        <div role="menu">
          <button type="button" role="menuitem">
            Item
          </button>
        </div>
        <Search />
      </>,
    )
    const item = screen.getByRole('menuitem', { name: 'Item' })
    await press(item)
    expect(item).toHaveFocus()
  })

  it('does nothing while a modal elsewhere is open', async () => {
    render(
      <>
        <div role="dialog" aria-modal="true" aria-label="Confirm">
          <button type="button">Stay</button>
        </div>
        <Search />
      </>,
    )
    const stay = screen.getByRole('button', { name: 'Stay' })
    await press(stay)
    expect(stay).toHaveFocus()
  })

  it('works inside the modal that holds the search field', async () => {
    render(
      <div role="dialog" aria-modal="true" aria-label="Search panel">
        <button type="button">Filter</button>
        <Search />
      </div>,
    )
    await press(screen.getByRole('button', { name: 'Filter' }))
    expect(screen.getByRole('textbox', { name: 'Search' })).toHaveFocus()
  })
})
