import { act, cleanup, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import ar from '../../../messages/ar.json'
import type { Locale } from '@/i18n/routing'

// WARNING: keep this import: it builds the people dialog's chunk before a test waits for the dialog.
import './thread-people-dialog'
import { renderInbox, reviewer, withReviewers } from './one-inbox.test-utils'
import type { ItemReviewer } from './types'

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

const settle = async (ms = 0) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

const TITLE = 'Walking through History'

const carded = (name: string, id: number) =>
  ({
    ...reviewer(name, id),
    person: { id, name, photo: null, bio: `${name} reads drafts.`, links: [], href: null },
  }) satisfies ItemReviewer
const SIX = ['Mona', 'Omar', 'Hana', 'Nada', 'Tarek', 'Sami'].map((name, index) =>
  carded(name, 40 + index),
)

const open = async (reviewers: ItemReviewer[], locale: Locale = 'en') => {
  const view = await renderInbox({ locale })
  const title = locale === 'en' ? TITLE : /./
  const options = screen.getAllByRole('option', { name: new RegExp(title) })
  const walking = options.find((option) => option.dataset.value?.endsWith(':150')) ?? options[0]!
  fireEvent.click(walking)
  await settle()
  const thread = Object.values(view.data.threads).find(({ documentId }) => documentId === 150)!
  view.reload(withReviewers(view.data, thread.title, reviewers))
  await settle()
}

const press = async (element: HTMLElement) => {
  fireEvent.click(element)
  await settle(600)
}
// WARNING: the hover fetches the dialog's chunk; a press alone leaves it suspended under fake timers.
const openEveryone = async (name: string) => {
  const count = screen.getByRole('button', { name })
  fireEvent.pointerEnter(count)
  await settle(100)
  await press(count)
}
const card = () => screen.getByRole('tooltip')
const details = () => screen.getByRole('complementary', { name: 'Details' })

describe('the cards of the people of a thread', () => {
  it('a face in the header opens its card', async () => {
    await open([carded('Mona Fathy', 41)])
    const faces = screen.getByRole('group', { name: '2 people in this thread' })
    await press(within(faces).getByRole('button', { name: 'Mona Fathy' }))
    expect(card()).toHaveTextContent('Mona Fathy')
    expect(card()).toHaveTextContent('Fellow')
    expect(card()).toHaveTextContent('Mona Fathy reads drafts.')
  })

  it('Escape on a face with an open card closes the card and leaves focus there', async () => {
    await open([carded('Mona Fathy', 41)])
    const face = within(screen.getByRole('group', { name: /in this thread/ })).getByRole('button', {
      name: 'Mona Fathy',
    })
    face.focus()
    await press(face)
    fireEvent.keyDown(face, { key: 'Escape' })
    await settle(600)
    expect(screen.queryByRole('tooltip')).toBeNull()
    expect(face).toHaveFocus()
  })

  it('Details lists the owner on two lines, like a reviewer, and its row opens the card', async () => {
    await open([carded('Mona Fathy', 41)])
    const owners = within(details()).getByRole('region', { name: /^Owner\b/ })
    const row = within(owners).getByRole('button', { name: /Raju Hittalamani.*Member/ })
    await press(row)
    expect(card()).toHaveTextContent('Writes about walking in the old city.')
  })

  it('a reviewer row has its card trigger beside the remove button, never around it', async () => {
    await open([carded('Mona Fathy', 41)])
    const section = within(details()).getByRole('region', { name: /^Reviewers/ })
    const remove = within(section).getByRole('button', { name: 'Remove Mona Fathy as reviewer' })
    const row = within(section).getByRole('button', { name: /Mona Fathy.*Waiting/ })
    expect(row).not.toContainElement(remove)
    expect(section.querySelector('button button')).toBeNull()
    await press(row)
    expect(card()).toHaveTextContent('Mona Fathy reads drafts.')
  })

  it('the count of the rest opens everyone, owners then reviewers', async () => {
    await open(SIX)
    await openEveryone('Show 2 more people')
    const dialog = await screen.findByRole('dialog', { name: 'People in this thread' })
    const owners = within(dialog).getByRole('region', { name: /^Owner\b/ })
    const reviewers = within(dialog).getByRole('region', { name: /^Reviewers/ })
    expect(within(owners).getAllByRole('listitem')).toHaveLength(1)
    expect(within(reviewers).getAllByRole('listitem')).toHaveLength(6)
    expect(reviewers).toHaveTextContent('Sami · WaitingFellow')
    await press(within(dialog).getByRole('button', { name: 'Close' }))
    await settle(2000)
    expect(screen.queryByRole('dialog', { name: 'People in this thread' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Show 2 more people' })).toHaveFocus()
  })

  it('names the count and the dialog in Arabic', async () => {
    await open(SIX, 'ar')
    await openEveryone('اعرض شخصين آخرين')
    const dialog = await screen.findByRole('dialog', { name: ar.Portal.oneInbox.item.peopleTitle })
    expect(within(dialog).getByRole('region', { name: /^المالك/ })).toBeInTheDocument()
  })
})
