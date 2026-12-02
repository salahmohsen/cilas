import { act, cleanup, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { renderInbox } from './one-inbox.test-utils'

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
})
afterEach(async () => {
  // WARNING: run motion's queued frames on the fake clock, as one-inbox.dom.test.tsx does.
  await vi.advanceTimersByTimeAsync(2000)
  cleanup()
  await vi.advanceTimersByTimeAsync(2000)
  vi.useRealTimers()
  window.localStorage.clear()
})

const settle = async (ms = 0) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

const list = () => screen.getByRole('listbox')
const row = (title: string) => within(list()).getByRole('option', { name: new RegExp(title) })
const openRow = async (title: string) => {
  fireEvent.click(row(title))
  await settle()
}
const events = () =>
  within(screen.getByRole('list', { name: 'Conversation' })).getAllByRole('listitem')
const box = () => document.querySelector<HTMLTextAreaElement>('[data-inbox-focus="composer"]')!
const modes = (name = 'Message type') => screen.getByRole('group', { name })
const mode = (name: string, group = 'Message type') =>
  within(modes(group)).getByRole('button', { name })
const card = () => box().closest('[data-mode]')!

describe('the Reply | Note switch', () => {
  it('shows for an admin, and never for an owner', async () => {
    await renderInbox({ side: 'admin' })
    await openRow('Materialities of Empire')
    expect(mode('Reply')).toHaveAttribute('aria-pressed', 'true')
    expect(mode('Note')).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText('Visible to Lies T. Defever')).toBeInTheDocument()
    cleanup()

    await renderInbox({ side: 'owner' })
    await openRow('Walking through History')
    expect(screen.queryByRole('group', { name: 'Message type' })).toBeNull()
    expect(card()).toHaveAttribute('data-mode', 'reply')
  })

  it('Note turns the card amber, says who reads it, and sends an internal note', async () => {
    const { writes } = await renderInbox({ side: 'admin' })
    await openRow('Materialities of Empire')
    const before = events().length
    fireEvent.click(mode('Note'))
    await settle()
    expect(card()).toHaveAttribute('data-mode', 'note')
    expect(screen.getByText('Only admins and reviewers see notes')).toBeInTheDocument()
    expect(box()).toHaveAccessibleName('Internal note for admins and reviewers')
    expect(box()).toHaveAttribute('placeholder', 'Write a note for admins and reviewers')
    expect(screen.queryByRole('button', { name: 'Send' })).toBeNull()

    fireEvent.change(box(), { target: { value: 'Check the second source first.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add note' }))
    await settle()

    expect(writes.filter(({ url }) => url.endsWith('/message'))).toEqual([
      {
        url: '/api/thread-events/message',
        body: { course: 217, body: 'Check the second source first.', visibility: 'internal' },
      },
    ])
    expect(events()).toHaveLength(before + 1)
    const added = events().at(-1)!
    expect(added).toHaveAttribute('data-visibility', 'internal')
    expect(added).toHaveTextContent('Internal note')
    expect(added).toHaveTextContent('Check the second source first.')
    expect(row('Materialities of Empire')).toHaveTextContent(
      'Internal note, You: Check the second source first.',
    )
    expect(card()).toHaveAttribute('data-mode', 'note')
    expect(mode('Note')).toHaveAttribute('aria-pressed', 'true')
  })

  it('a reply carries no visibility, and another item starts in Reply', async () => {
    const { writes } = await renderInbox({ side: 'admin' })
    await openRow('Materialities of Empire')
    fireEvent.change(box(), { target: { value: 'Thank you.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await settle()
    expect(writes.find(({ url }) => url.endsWith('/message'))?.body).not.toHaveProperty(
      'visibility',
    )

    fireEvent.click(mode('Note'))
    await settle()
    await openRow('Walking through History')
    expect(card()).toHaveAttribute('data-mode', 'reply')
    await openRow('Materialities of Empire')
    expect(card()).toHaveAttribute('data-mode', 'reply')
  })

  it('note words that are not sent stay a note when the reader comes back', async () => {
    await renderInbox({ side: 'admin' })
    await openRow('Materialities of Empire')
    fireEvent.click(mode('Note'))
    await settle()
    fireEvent.change(box(), { target: { value: 'Not for the owner.' } })
    await openRow('Walking through History')
    await openRow('Materialities of Empire')
    expect(box()).toHaveValue('Not for the owner.')
    expect(card()).toHaveAttribute('data-mode', 'note')
  })

  it('a note that does not save comes back as a note', async () => {
    await renderInbox({
      side: 'admin',
      reply: async ({ url }) =>
        url.endsWith('/message') ? new Response(null, { status: 500 }) : Response.json({}),
    })
    await openRow('Materialities of Empire')
    fireEvent.click(mode('Note'))
    await settle()
    fireEvent.change(box(), { target: { value: 'Private words.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add note' }))
    await settle()
    expect(box()).toHaveValue('Private words.')
    expect(card()).toHaveAttribute('data-mode', 'note')
  })

  it('speaks Arabic', async () => {
    await renderInbox({ side: 'admin', locale: 'ar' })
    fireEvent.click(within(list()).getAllByRole('option')[0]!)
    await settle()
    fireEvent.click(mode('ملاحظة', 'نوع الرسالة'))
    await settle()
    expect(screen.getByText('يرى الملاحظات المشرفون والمراجِعون فقط')).toBeInTheDocument()
    expect(box()).toHaveAttribute('placeholder', 'اكتب ملاحظة للمشرفين والمراجِعين')
    expect(screen.getByRole('button', { name: 'أضف ملاحظة' })).toBeInTheDocument()
  })
})
