import { act, fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { isOpenStatus, sendCount } from '@/lib/thread-state'

import ar from '../../../messages/ar.json'
import en from '../../../messages/en.json'
import { renderWithIntl } from '../../../testing/intl.test-utils'
import { createFixtureSource } from './fixture-source'
import { reviewer } from './one-inbox.test-utils'
import { ReviewerList } from './reviewer-list'
import { statusOf } from './thread-model'
import type { ItemReviewer, ItemThread } from './types'

const articleThread = async () => {
  const { threads } = await createFixtureSource({
    locale: 'en',
    now: new Date('2036-03-04T12:00:00.000Z'),
  }).load()
  return Object.values(threads).find(({ type }) => type === 'article')!
}

const show = async (
  reviewers: ItemReviewer[],
  {
    admin = true,
    onUnassign = vi.fn<(account: number) => Promise<void>>(),
    onAssign = vi.fn(),
    locale = 'en' as 'en' | 'ar',
  } = {},
) => {
  const base = await articleThread()
  const thread: ItemThread = {
    ...base,
    decision: { ...base.decision, canAssignReviewers: admin },
    reviewers,
  }
  const list = (shown: ItemReviewer[]) => (
    <ReviewerList
      thread={{ ...thread, reviewers: shown }}
      onAssign={onAssign}
      onAssignIntent={() => {}}
      onUnassign={onUnassign}
    />
  )
  const view = renderWithIntl(list(reviewers), { locale })
  return { ...view, thread, onUnassign, onAssign, reload: (next: ItemReviewer[]) => list(next) }
}

const button = (name: string) => screen.getByRole('button', { name })
const remove = (name: string) => button(`Remove ${name} as reviewer`)
const press = (element: HTMLElement) => act(async () => void fireEvent.click(element))
const three = () => [
  reviewer('Mona Fathy', 41, null, 'admin'),
  reviewer('Omar Said', 42, null, 'student'),
  reviewer('Hana Adel', 43, null, 'member'),
]

describe('the assigned reviewers in Details', () => {
  it('writes the whole name on one line, the role and the status below, and the count in the heading', async () => {
    const newest = sendCount((await articleThread()).events)
    expect(newest).toBeGreaterThan(1)
    await show([
      reviewer('Mona Fathy', 41, null, 'admin'),
      reviewer('Omar Said', 42, newest, 'fellow'),
      reviewer('Hana Adel', 43, 1, 'student'),
    ])
    expect(screen.getByRole('heading', { name: 'Reviewers 3' })).toBeInTheDocument()
    const rows = screen.getAllByRole('listitem')
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining('Mona FathyAdminWaiting'),
      expect.stringContaining('Omar SaidFellowApproved'),
      expect.stringContaining('Hana AdelStudentApproved v1'),
    ])
  })

  it('asks in the row before it removes, with focus on Cancel', async () => {
    const { onUnassign } = await show(three())
    await press(remove('Omar Said'))
    const strip = screen.getByRole('group', { name: 'Remove Omar Said?' })
    expect(strip).toHaveTextContent('They lose access to this thread right away')
    expect(document.activeElement).toBe(within(strip).getByRole('button', { name: 'Cancel' }))
    expect(onUnassign).not.toHaveBeenCalled()
  })

  it('cancels on Escape and returns focus to the remove button', async () => {
    await show(three())
    await press(remove('Omar Said'))
    await act(async () => void fireEvent.keyDown(document.activeElement!, { key: 'Escape' }))
    expect(screen.queryByRole('group', { name: 'Remove Omar Said?' })).toBeNull()
    expect(document.activeElement).toBe(remove('Omar Said'))
  })

  it('confirms one row at a time', async () => {
    await show(three())
    await press(remove('Mona Fathy'))
    await press(remove('Hana Adel'))
    expect(screen.queryByRole('group', { name: 'Remove Mona Fathy?' })).toBeNull()
    expect(screen.getByRole('group', { name: 'Remove Hana Adel?' })).toBeInTheDocument()
  })

  it.each([
    { removed: 'Omar Said', account: 42, next: 'Hana Adel' },
    { removed: 'Hana Adel', account: 43, next: 'Omar Said' },
  ])(
    'announces the removal of $removed and moves focus to $next',
    async ({ removed, account, next }) => {
      const view = await show(three())
      await press(remove(removed))
      await press(button('Remove'))
      expect(view.onUnassign).toHaveBeenCalledWith(account)
      expect(screen.getByRole('status')).toHaveTextContent(`Removed ${removed} as reviewer`)
      view.rerender(view.reload(three().filter((entry) => entry.account !== account)))
      await act(async () => {})
      expect(document.activeElement).toBe(remove(next))
    },
  )

  it('moves focus to Assign reviewer when the last one leaves', async () => {
    const view = await show([reviewer('Mona Fathy', 41)])
    await press(remove('Mona Fathy'))
    await press(button('Remove'))
    view.rerender(view.reload([]))
    await act(async () => {})
    expect(screen.getByText('No reviewers yet.')).toBeInTheDocument()
    expect(document.activeElement).toBe(button('Assign reviewer'))
  })

  it('keeps the question and says so when the removal fails', async () => {
    const refuse = async () => {
      throw new Error('no')
    }
    await show(three(), { onUnassign: refuse as never })
    await press(remove('Omar Said'))
    await press(button('Remove'))
    expect(screen.getByRole('alert')).toHaveTextContent('The reviewer was not removed. Try again.')
    expect(screen.getByRole('group', { name: 'Remove Omar Said?' })).toBeInTheDocument()
  })

  it('shows the reviewers to the others with no controls, and nothing when there are none', async () => {
    const { unmount } = await show([reviewer('Mona Fathy', null)], { admin: false })
    expect(screen.getByText('Mona Fathy')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Remove/ })).toBeNull()
    expect(screen.getAllByRole('button')).toHaveLength(1)
    unmount()

    const { container } = await show([], { admin: false })
    expect(container).toBeEmptyDOMElement()
  })

  it('offers no Assign reviewer on a closed thread: it has no reviewers', async () => {
    const base = await articleThread()
    const last = base.events.at(-1)!
    const thread: ItemThread = {
      ...base,
      decision: { ...base.decision, canAssignReviewers: true },
      reviewers: [],
      events: [
        ...base.events,
        { id: 'withdrawn', at: last.at, actor: last.actor, kind: 'status', status: 'withdrawn' },
      ],
    }
    const { container } = renderWithIntl(
      <ReviewerList
        thread={thread}
        onAssign={vi.fn()}
        onAssignIntent={() => {}}
        onUnassign={vi.fn()}
      />,
      { locale: 'en' },
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('shows the reviewers of a closed thread to an admin, with no controls', async () => {
    const { threads } = await createFixtureSource({
      locale: 'en',
      now: new Date('2036-03-04T12:00:00.000Z'),
    }).load()
    const closed = Object.values(threads).find((thread) => !isOpenStatus(statusOf(thread)))!
    renderWithIntl(
      <ReviewerList
        thread={{ ...closed, reviewers: [reviewer('Mona Fathy', 41)] }}
        onAssign={vi.fn()}
        onAssignIntent={() => {}}
        onUnassign={vi.fn()}
      />,
      { locale: 'en' },
    )
    expect(screen.getByText('Mona Fathy')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^(Remove|Assign)/ })).toBeNull()
  })

  it('has every reviewer word in Arabic too', async () => {
    const keys = (node: object) =>
      Object.entries(node).flatMap(([key, value]) =>
        typeof value === 'string' ? [key] : Object.keys(value).map((inner) => `${key}.${inner}`),
      )
    expect(keys(ar.Portal.oneInbox.reviewers)).toEqual(keys(en.Portal.oneInbox.reviewers))
    await show([reviewer('Mona Fathy', 41, null, 'student')], { locale: 'ar' })
    expect(screen.getByRole('listitem')).toHaveTextContent('Mona Fathyطالبفي الانتظار')
  })
})
