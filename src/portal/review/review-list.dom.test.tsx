import { cleanup, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { renderInPortal, row } from '../../../testing/review-pane.test-utils'
import { ReviewList } from './review-list'

afterEach(cleanup)

describe('ReviewList', () => {
  it('the title is the only link; the selected row has aria-current', () => {
    renderInPortal(
      <ReviewList
        rows={[
          row(1),
          row(2, { collection: 'courses', kind: 'course', title: { en: 'A course', ar: null } }),
        ]}
        selected="review:courses:2"
        now={new Date('2036-03-04T10:00:00.000Z')}
        locale="en"
      />,
    )
    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(2)
    for (const item of items) expect(within(item).getAllByRole('link')).toHaveLength(1)
    const first = within(items[0]!).getByRole('link', { name: 'Article 1' })
    expect(first).toHaveAttribute('href', '/en/spaces/review/articles/1')
    expect(first).not.toHaveAttribute('aria-current')
    expect(within(items[1]!).getByRole('link', { name: 'A course' })).toHaveAttribute(
      'aria-current',
      'true',
    )
  })

  it('meta says who owns it and how long it waits', () => {
    renderInPortal(
      <ReviewList
        rows={[row(1), row(2, { since: '2036-03-04T09:00:00.000Z', owners: [] })]}
        selected={null}
        now={new Date('2036-03-04T10:00:00.000Z')}
        locale="en"
      />,
    )
    expect(screen.getByText('Mona · Waiting 3 days')).toBeInTheDocument()
    expect(screen.getByText('Waiting since today')).toBeInTheDocument()
  })
})
