import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'

import { OpenRows, type OpenRow } from '@/components/open-rows'

import { IntlProvider } from '../../testing/intl.test-utils'

afterEach(cleanup)

const row = (title: string, kind: string, deadline: string, programme = false) =>
  ({
    id: title,
    href: `/en/study/${title.toLowerCase().replaceAll(' ', '-')}`,
    title,
    kind,
    programme,
    fellows: 'Nour Adel',
    deadline,
  }) satisfies OpenRow

const ROWS = [
  row('Bridge Programme', 'Programme', 'Closes January 15', true),
  row('Reading Arendt', 'Thematic Course', 'Closes January 2'),
  row('Translation lab', 'Lab', 'Closes January 9'),
  row('On Oedipus', 'Thematic Course', 'Open until filled'),
]

const titles = () =>
  within(screen.getByRole('list'))
    .getAllByRole('link')
    .map((link) => link.textContent)

describe('open for registration rows', () => {
  it('keeps the given order, programmes first, under one All tab', async () => {
    render(<OpenRows rows={ROWS} />, { wrapper: IntlProvider })

    expect(titles()).toEqual([
      'Bridge Programme',
      'Reading Arendt',
      'Translation lab',
      'On Oedipus',
    ])
    const tabs = within(screen.getByRole('navigation', { name: 'Filter by kind' }))
    expect(tabs.getAllByRole('button').map((b) => b.textContent)).toEqual([
      'All',
      'Programme',
      'Thematic Course',
      'Lab',
    ])
    expect(screen.getAllByRole('button', { name: 'All' })).toHaveLength(1)
    expect(tabs.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true')

    await userEvent.click(tabs.getByRole('button', { name: 'Thematic Course' }))
    expect(titles()).toEqual(['Reading Arendt', 'On Oedipus'])
    expect(tabs.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('shows each deadline in its row', () => {
    render(<OpenRows rows={ROWS.slice(0, 1)} />, { wrapper: IntlProvider })
    expect(screen.queryByRole('navigation')).toBeNull()
    expect(screen.getByRole('listitem')).toHaveTextContent('Closes January 15')
  })
})
