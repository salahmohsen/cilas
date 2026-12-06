import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { ListSearch } from './list-search'

const renderSearch = (props: { q?: string | null; keep?: Record<string, string | null> } = {}) =>
  render(
    <ListSearch
      q={props.q ?? null}
      keep={props.keep ?? { show: null, view: null }}
      action="/en/tower/articles"
      label="Search"
      clearLabel="Clear search"
    />,
  )

afterEach(cleanup)

describe('ListSearch', () => {
  it('the search is a GET form to the list path', () => {
    renderSearch({ q: 'notes' })
    const form = screen.getByRole('search')
    expect(form.getAttribute('method')).toBe('get')
    expect(form.getAttribute('action')).toBe('/en/tower/articles')
    const inputs = form.querySelectorAll('input[name="q"]')
    expect(inputs).toHaveLength(1)
    expect((inputs[0] as HTMLInputElement).value).toBe('notes')
    expect(screen.getByRole('searchbox', { name: 'Search' })).toBe(inputs[0])
  })

  it('a set tab and view add one hidden input each', () => {
    renderSearch({ keep: { show: 'needsYou', view: 'grid' } })
    const form = screen.getByRole('search')
    const value = (name: string) =>
      [...form.querySelectorAll<HTMLInputElement>(`input[type="hidden"][name="${name}"]`)].map(
        (input) => input.value,
      )
    expect(value('show')).toEqual(['needsYou'])
    expect(value('view')).toEqual(['grid'])
  })

  it('with no tab and the list view there is no hidden input', () => {
    renderSearch()
    expect(screen.getByRole('search').querySelectorAll('input[type="hidden"]')).toHaveLength(0)
  })

  it('a click on the field around the input, the icon or the padding, focuses the input', () => {
    renderSearch()
    const box = screen.getByRole('searchbox', { name: 'Search' })
    const shell = box.parentElement!
    expect(document.activeElement).not.toBe(box)
    fireEvent.click(shell)
    expect(document.activeElement).toBe(box)
  })

  it('typing changes the value', () => {
    renderSearch()
    const box = screen.getByRole('searchbox', { name: 'Search' })
    fireEvent.change(box, { target: { value: 'new text' } })
    expect((box as HTMLInputElement).value).toBe('new text')
  })
})
