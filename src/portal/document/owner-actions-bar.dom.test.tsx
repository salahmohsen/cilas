import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { ToastStack, ToastStackProvider } from '@/components/arc/toast-stack/toast-stack'
import type { OwnerMoveResult } from '@/lib/owner-moves'
import type { StatusKey } from '@/lib/review-status'

import { IntlProvider } from '../../../testing/intl.test-utils'
import { OwnerActionsBar } from './owner-actions-bar'

afterEach(cleanup)

const setup = (
  statusKey: StatusKey,
  result: OwnerMoveResult | ((input: { move: string }) => Promise<OwnerMoveResult>) = { ok: true },
) => {
  const calls: unknown[] = []
  const action = async (input: { move: string }) => {
    calls.push(input)
    return typeof result === 'function' ? result(input) : result
  }
  const tree = (key: StatusKey) => (
    <IntlProvider>
      <ToastStackProvider>
        <div data-review-banner tabIndex={-1} />
        <OwnerActionsBar collection="articles" id={7} statusKey={key} act={action} />
        <ToastStack label="Notices" />
      </ToastStackProvider>
    </IntlProvider>
  )
  const view = render(tree(statusKey))
  return { calls, view, again: (key: StatusKey) => view.rerender(tree(key)) }
}

describe('OwnerActionsBar', () => {
  it('Withdraw calls the action and moves focus to the new first button', async () => {
    const { calls, again } = setup('submitted')
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw' }))
    await act(async () => {})
    expect(calls).toContainEqual({ collection: 'articles', id: 7, move: 'withdraw' })
    again('published')
    expect(screen.getByRole('button', { name: 'Request removal' })).toHaveFocus()
  })

  it('focus goes to the banner when the new state has no button', async () => {
    const { again } = setup('submitted')
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw' }))
    await act(async () => {})
    again('draft')
    expect(document.querySelector('[data-review-banner]')).toHaveFocus()
  })

  it('both withdraws make the withdraw move', async () => {
    const { calls } = setup('published_edits')
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw changes' }))
    await act(async () => {})
    expect(calls).toContainEqual({ collection: 'articles', id: 7, move: 'withdraw' })
  })

  it('decided shows the line', async () => {
    const { again } = setup('submitted', { ok: false, reason: 'decided' })
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw' }))
    await act(async () => {})
    expect(screen.getByRole('status')).toHaveTextContent(
      'An admin decided this while you withdrew it.',
    )
    again('published')
    expect(screen.getByRole('button', { name: 'Request removal' })).toHaveFocus()
  })

  it('a refusal shows an alert and keeps the buttons', async () => {
    setup('submitted', { ok: false, reason: 'refused' })
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw' }))
    await act(async () => {})
    expect(screen.getByRole('alert')).toHaveTextContent('Not saved')
    expect(screen.getByRole('button', { name: 'Withdraw' })).toBeInTheDocument()
  })

  it('an incomplete send names what is missing', async () => {
    setup('submitted', { ok: false, reason: 'incomplete', missing: ['description', 'syllabus'] })
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw' }))
    await act(async () => {})
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Not sent. Add a description and a session in the dashboard, then try again.',
    )
  })

  it('Discard shows the restore line and Restore them calls restore with restoreFrom', async () => {
    const { calls, again } = setup('published_unsent', { ok: true, restoreFrom: 41 })
    fireEvent.click(screen.getByRole('button', { name: 'Discard my changes' }))
    await act(async () => {})
    expect(calls).toContainEqual({ collection: 'articles', id: 7, move: 'discard' })
    again('published')
    const line = document.querySelector<HTMLElement>('[data-restore-line]')!
    expect(line).toHaveTextContent('Your changes were discarded.')
    expect(screen.getAllByText('Your changes were discarded.').length).toBeGreaterThan(1)
    fireEvent.click(within(line).getByRole('button', { name: 'Restore them' }))
    await act(async () => {})
    expect(calls.at(-1)).toEqual({ collection: 'articles', id: 7, move: 'restore', from: 41 })
  })

  it('after Restore on the line, the toast and the line are gone, so no second Restore is offered', async () => {
    const { calls, again } = setup('published_unsent', { ok: true, restoreFrom: 41 })
    fireEvent.click(screen.getByRole('button', { name: 'Discard my changes' }))
    await act(async () => {})
    again('published')
    const line = document.querySelector<HTMLElement>('[data-restore-line]')!
    fireEvent.click(within(line).getByRole('button', { name: 'Restore them' }))
    await act(async () => {})
    expect(document.querySelector('[data-restore-line]')).toBeNull()
    await waitFor(() => expect(screen.queryByText('Your changes were discarded.')).toBeNull())
    expect(screen.queryByRole('button', { name: 'Restore them' })).toBeNull()
    expect(calls.filter((call) => (call as { move: string }).move === 'restore')).toHaveLength(1)
  })

  it('a failed Restore keeps the Restore button, and a second try can succeed', async () => {
    let restores = 0
    const { calls, again } = setup('published_unsent', async ({ move }) =>
      move === 'discard'
        ? { ok: true, restoreFrom: 41 }
        : ++restores === 1
          ? { ok: false, reason: 'busy' }
          : { ok: true },
    )
    fireEvent.click(screen.getByRole('button', { name: 'Discard my changes' }))
    await act(async () => {})
    again('published')
    const line = () => document.querySelector<HTMLElement>('[data-restore-line]')!
    fireEvent.click(within(line()).getByRole('button', { name: 'Restore them' }))
    await act(async () => {})
    expect(screen.getByRole('alert')).toBeInTheDocument()
    fireEvent.click(within(line()).getByRole('button', { name: 'Restore them' }))
    await act(async () => {})
    expect(document.querySelector('[data-restore-line]')).toBeNull()
    expect(calls.filter((call) => (call as { move: string }).move === 'restore')).toHaveLength(2)
  })

  it('the toast Restore and the line Restore run one restore between them', async () => {
    let release: (result: OwnerMoveResult) => void = () => {}
    const { calls, again } = setup('published_unsent', ({ move }) =>
      move === 'discard'
        ? Promise.resolve({ ok: true, restoreFrom: 41 })
        : new Promise<OwnerMoveResult>((resolve) => (release = resolve)),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Discard my changes' }))
    await act(async () => {})
    again('published')
    const [toastRestore] = screen
      .getAllByRole('button', { name: 'Restore them' })
      .filter((button) => !button.closest('[data-restore-line]'))
    fireEvent.click(document.querySelector<HTMLElement>('[data-restore-line] button')!)
    fireEvent.click(toastRestore!)
    release({ ok: true })
    await act(async () => {})
    expect(calls.filter((call) => (call as { move: string }).move === 'restore')).toHaveLength(1)
  })

  it('the buttons share one fixed-size class, so the area keeps its inline size', () => {
    setup('published_unsent')
    const sizes = [...document.querySelectorAll<HTMLElement>('[data-owner-button]')].map((button) =>
      button.className.split(' ').find((name) => name.includes('button')),
    )
    expect(sizes).toHaveLength(2)
    expect(new Set(sizes).size).toBe(1)
  })

  it('has no area at a state with no move and no line', () => {
    setup('draft')
    expect(screen.queryByRole('group')).toBeNull()
  })
})
