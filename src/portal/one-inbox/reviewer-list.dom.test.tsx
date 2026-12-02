import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { sendCount } from '@/lib/thread-state'

import { renderWithIntl } from '../../../testing/intl.test-utils'
import { createFixtureSource } from './fixture-source'
import { ReviewerList } from './reviewer-list'
import type { ItemReviewer, ItemThread } from './types'

const articleThread = async () => {
  const { threads } = await createFixtureSource({
    locale: 'en',
    now: new Date('2036-03-04T12:00:00.000Z'),
  }).load()
  return Object.values(threads).find(({ type }) => type === 'article')!
}

const reviewer = (name: string, approvedVersion: number | null, account: number | null) =>
  ({
    name,
    account,
    assignedAt: '2036-03-01T10:00:00.000Z',
    approvedAt: approvedVersion === null ? null : '2036-03-02T10:00:00.000Z',
    approvedVersion,
  }) satisfies ItemReviewer

const show = (thread: ItemThread, onUnassign = vi.fn(), onAssign = vi.fn()) =>
  renderWithIntl(
    <ReviewerList
      thread={thread}
      busy={null}
      failed={false}
      onAssign={onAssign}
      onAssignIntent={() => {}}
      onUnassign={onUnassign}
    />,
    { locale: 'en' },
  )

describe('the assigned reviewers in Details', () => {
  it('lets an admin assign and remove, and says where each review stands', async () => {
    const thread = await articleThread()
    const newest = sendCount(thread.events)
    expect(newest).toBeGreaterThan(1)
    const onUnassign = vi.fn()
    const onAssign = vi.fn()
    show(
      {
        ...thread,
        decision: { ...thread.decision, canAssignReviewers: true },
        reviewers: [
          reviewer('Mona Fathy', null, 41),
          reviewer('Omar Said', newest, 42),
          reviewer('Hana Adel', 1, 43),
        ],
      },
      onUnassign,
      onAssign,
    )
    expect(screen.getByRole('heading', { name: 'Assigned reviewers' })).toBeInTheDocument()
    const items = screen.getAllByRole('listitem')
    expect(items.map((item) => item.textContent)).toEqual([
      expect.stringContaining('Waiting'),
      expect.stringContaining('Initially approved'),
      expect.stringContaining('Approved v1'),
    ])
    fireEvent.click(screen.getByRole('button', { name: 'Remove Omar Said as reviewer' }))
    expect(onUnassign).toHaveBeenCalledWith(42)
    fireEvent.click(screen.getByRole('button', { name: 'Assign reviewer' }))
    expect(onAssign).toHaveBeenCalledOnce()
  })

  it('shows the reviewers to the others with no controls, and nothing when there are none', async () => {
    const thread = await articleThread()
    const { unmount } = show({
      ...thread,
      decision: { ...thread.decision, canAssignReviewers: false },
      reviewers: [reviewer('Mona Fathy', null, null)],
    })
    expect(screen.getByText('Mona Fathy')).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
    unmount()

    const { container } = show({
      ...thread,
      decision: { ...thread.decision, canAssignReviewers: false },
      reviewers: [],
    })
    expect(container).toBeEmptyDOMElement()
  })
})
