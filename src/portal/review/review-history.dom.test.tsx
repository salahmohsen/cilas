import { cleanup, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import type { ReviewHistoryRow } from '@/lib/review-history'

import { renderWithIntl } from '../../../testing/intl.test-utils'
import { ReviewHistory } from './review-history'

afterEach(cleanup)

const rows: ReviewHistoryRow[] = [
  {
    at: '2036-03-04T10:00:00.000Z',
    from: 'draft',
    to: 'submitted',
    request: null,
    note: null,
    actorName: 'Mona',
  },
  {
    at: '2036-03-05T10:00:00.000Z',
    from: 'submitted',
    to: 'changes_requested',
    request: null,
    note: 'Cut the intro',
    actorName: null,
  },
]

describe('ReviewHistory', () => {
  it('is closed for an owner, counts rows in the summary and lists oldest first', () => {
    renderWithIntl(<ReviewHistory rows={rows} open={false} locale="en" />)
    const details = document.querySelector('details')!
    expect(details.open).toBe(false)
    expect(screen.getByText('History (2)')).toBeInTheDocument()
    const items = [...document.querySelectorAll('li')].map((li) => li.textContent)
    expect(items[0]).toContain('Mona moved it from Draft to Submitted')
    expect(items[1]).toContain('Someone moved it from Submitted to Changes requested')
    expect(items[1]).toContain('Cut the intro')
    expect(screen.getByText('Cut the intro')).toHaveAttribute('dir', 'auto')
  })

  it('is open for an admin', () => {
    renderWithIntl(<ReviewHistory rows={rows} open locale="en" />)
    expect(document.querySelector('details')!.open).toBe(true)
  })

  it('writes the date in a time element', () => {
    renderWithIntl(<ReviewHistory rows={rows} open locale="en" />)
    const time = document.querySelector('time')!
    expect(time.getAttribute('datetime')).toBe('2036-03-04T10:00:00.000Z')
    expect(time.textContent).toContain('2036')
  })

  it('with no rows says so', () => {
    renderWithIntl(<ReviewHistory rows={[]} open={false} locale="en" />)
    expect(screen.getByText('History (0)')).toBeInTheDocument()
    expect(screen.getByText('No review moves yet.')).toBeInTheDocument()
  })

  it('names the removal request', () => {
    renderWithIntl(<ReviewHistory rows={[{ ...rows[0]!, request: 'removal' }]} open locale="en" />)
    expect(document.querySelector('li')!.textContent).toContain('asking to remove it')
  })

  it('a decision on a removal request does not say the decider asked for removal', () => {
    renderWithIntl(
      <ReviewHistory
        rows={[{ ...rows[1]!, to: 'approved', request: 'removal', actorName: 'Admin' }]}
        open
        locale="en"
      />,
    )
    expect(document.querySelector('li')!.textContent).not.toContain('asking to remove it')
  })
})
