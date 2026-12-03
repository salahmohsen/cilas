import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Combobox } from '@/components/arc/combobox/combobox'

import './assign-reviewer-modal'
import { renderInbox, reviewer, withReviewers, type Write } from './one-inbox.test-utils'

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
})
afterEach(async () => {
  await vi.advanceTimersByTimeAsync(2000)
  cleanup()
  await vi.advanceTimersByTimeAsync(2000)
  vi.useRealTimers()
  window.localStorage.clear()
})

const TITLE = 'Walking through History'

const settle = async (ms = 0) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

const CANDIDATES = [
  { id: 51, name: 'Nada Kamal', email: 'nada@example.org' },
  { id: 52, name: 'Tarek Sami', email: 'tarek@example.org' },
]

const server =
  (refused: number[] = []) =>
  async ({ url, body }: Write) => {
    if (url.startsWith('/api/thread-reviewers/candidates')) {
      return Response.json({ candidates: CANDIDATES })
    }
    if (url === '/api/thread-reviewers/assign' && refused.includes(body.userId as number)) {
      return new Response('no', { status: 400 })
    }
    return Response.json({ doc: { id: 1, at: new Date().toISOString() }, events: [] })
  }

const open = async (refused: number[] = [], assigned = [reviewer('Mona Fathy', 41)]) => {
  const view = await renderInbox({ reply: server(refused) })
  fireEvent.click(
    within(screen.getByRole('listbox', { name: 'Inbox items' })).getByRole('option', {
      name: new RegExp(TITLE),
    }),
  )
  view.reload(withReviewers(view.data, TITLE, assigned))
  await settle()
  fireEvent.pointerEnter(screen.getByRole('button', { name: 'Assign reviewer' }))
  await settle(1000)
  fireEvent.click(screen.getByRole('button', { name: 'Assign reviewer' }))
  const dialog = await screen.findByRole(
    'dialog',
    { name: 'Assign a reviewer' },
    { timeout: 15_000 },
  )
  await settle(400)
  return { ...view, dialog }
}

const field = () => screen.getByRole('combobox', { name: 'Account' })
const pick = async (name: string) => {
  fireEvent.input(field(), { target: { value: name.slice(0, 3) } })
  await settle(400)
  fireEvent.click(screen.getByRole('option', { name: new RegExp(name) }))
  await settle(400)
}
const queued = () => screen.queryByRole('list', { name: 'Reviewers to assign' })
const press = async (element: HTMLElement) => {
  fireEvent.click(element)
  await settle()
}
const assigns = (writes: Write[]) =>
  writes.filter(({ url }) => url === '/api/thread-reviewers/assign').map(({ body }) => body.userId)

describe('the assign dialog', () => {
  it('asks the server nothing until the reader types, and shows no list on an empty field', async () => {
    const { writes } = await open()
    expect(field()).toHaveFocus()
    await settle(400)
    expect(writes.filter(({ url }) => url.startsWith('/api/thread-reviewers/candidates'))).toEqual(
      [],
    )
    expect(field()).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('listbox', { name: 'Account' })).toBeNull()
    fireEvent.input(field(), { target: { value: 'Nad' } })
    await settle(400)
    expect(
      writes.filter(({ url }) => url.startsWith('/api/thread-reviewers/candidates')).at(-1)!.url,
    ).toContain('q=Nad')
    expect(field()).toHaveAttribute('aria-expanded', 'true')
  })

  it('says it is searching, never "no match", until the answer for the typed words arrives', async () => {
    await open()
    fireEvent.input(field(), { target: { value: 'Nad' } })
    await settle()
    expect(screen.getByRole('listbox', { name: 'Account options' })).toHaveTextContent('Searching…')
    await settle(400)
    expect(screen.getByRole('option', { name: /Nada Kamal/ })).toBeInTheDocument()
    fireEvent.input(field(), { target: { value: 'zzz' } })
    await settle()
    expect(screen.getByRole('listbox', { name: 'Account options' })).toHaveTextContent('Searching…')
  })

  it('leaves Escape to what holds the field while no list shows', () => {
    render(<Combobox label="Account" options={[]} openOnEmpty={false} autoFocus />)
    expect(fireEvent.keyDown(field(), { key: 'Escape' })).toBe(true)
    fireEvent.input(field(), { target: { value: 'Nad' } })
    expect(fireEvent.keyDown(field(), { key: 'Escape' })).toBe(false)
  })

  it('queues picks as chips, drops the last on Backspace, assigns all in one press and closes', async () => {
    const { dialog, writes } = await open()
    expect(within(dialog).getByRole('button', { name: 'Assign' })).toBeDisabled()
    await pick('Nada Kamal')
    expect(field()).toHaveValue('')
    await pick('Tarek Sami')
    expect(within(queued()!).getAllByRole('listitem')).toHaveLength(2)
    expect(within(dialog).getByRole('button', { name: 'Assign 2 reviewers' })).toBeEnabled()

    fireEvent.keyDown(field(), { key: 'Backspace' })
    await settle()
    expect(within(queued()!).getAllByRole('listitem')).toHaveLength(1)
    expect(dialog).toHaveTextContent('Removed Tarek Sami from selection')

    await pick('Tarek Sami')
    await press(within(dialog).getByRole('button', { name: 'Assign 2 reviewers' }))
    expect(assigns(writes)).toEqual([51, 52])
    await settle(1000)
    expect(screen.queryByRole('dialog', { name: 'Assign a reviewer' })).toBeNull()
  })

  it('keeps only the accounts that were not assigned, and says so', async () => {
    const { dialog } = await open([52])
    await pick('Nada Kamal')
    await pick('Tarek Sami')
    await press(within(dialog).getByRole('button', { name: 'Assign 2 reviewers' }))
    expect(within(queued()!).getAllByRole('listitem')).toHaveLength(1)
    expect(queued()).toHaveTextContent('Tarek Sami')
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Some reviewers were not assigned.')
    expect(dialog).toHaveTextContent('Added Nada Kamal as reviewer')
    expect(screen.getByRole('dialog', { name: 'Assign a reviewer' })).toBeInTheDocument()
  })

  it('lists the assigned reviewers, and Escape on a question leaves the dialog open', async () => {
    const { dialog } = await open()
    expect(within(dialog).getByRole('heading', { name: 'Reviewers 1' })).toBeInTheDocument()
    expect(dialog).toHaveTextContent('Changes apply right away')
    const remove = () =>
      within(dialog).getByRole('button', { name: 'Remove Mona Fathy as reviewer' })
    await press(remove())
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    await settle(1000)
    expect(screen.getByRole('dialog', { name: 'Assign a reviewer' })).toBeInTheDocument()
    expect(within(dialog).queryByRole('group', { name: 'Remove Mona Fathy?' })).toBeNull()
    expect(document.activeElement).toBe(remove())
  })

  it('removes from the list and returns focus to the search when it empties', async () => {
    const view = await open()
    await press(within(view.dialog).getByRole('button', { name: 'Remove Mona Fathy as reviewer' }))
    await press(within(view.dialog).getByRole('button', { name: 'Remove' }))
    expect(view.dialog).toHaveTextContent('Removed Mona Fathy as reviewer')
    view.reload(withReviewers(view.data, TITLE, []))
    await settle()
    expect(document.activeElement).toBe(field())
  })

  it('filters the assigned reviewers once there are more than five', async () => {
    const names = ['Mona', 'Omar', 'Hana', 'Adel', 'Salma', 'Karim']
    const { dialog } = await open(
      [],
      names.map((name, index) => reviewer(name, 60 + index)),
    )
    fireEvent.change(within(dialog).getByRole('searchbox', { name: 'Filter reviewers' }), {
      target: { value: 'sal' },
    })
    await settle()
    expect(within(dialog).getAllByRole('button', { name: /as reviewer$/ })).toHaveLength(1)
  })

  it('keeps the Inbox open on Escape over a question in the Details column', async () => {
    const view = await renderInbox({ item: undefined })
    view.reload(withReviewers(view.data, TITLE, [reviewer('Mona Fathy', 41)]))
    fireEvent.click(
      within(screen.getByRole('listbox', { name: 'Inbox items' })).getByRole('option', {
        name: new RegExp(TITLE),
      }),
    )
    await settle()
    const remove = () => screen.getByRole('button', { name: 'Remove Mona Fathy as reviewer' })
    await press(remove())
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    await settle()
    expect(document.activeElement).toBe(remove())
  })
})
