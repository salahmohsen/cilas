import { act, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { renderInbox } from './one-inbox.test-utils'

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
})
afterEach(() => {
  vi.useRealTimers()
  window.localStorage.clear()
})

const settle = async (ms = 0) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

const list = () => screen.getByRole('listbox', { name: 'Inbox items' })
const row = (title: string | RegExp) =>
  within(list()).getByRole('option', {
    name: typeof title === 'string' ? new RegExp(title) : title,
  })
const openRow = async (title: string) => {
  fireEvent.click(row(title))
  await settle()
}
const thread = () => screen.getByRole('list', { name: 'Conversation' })
const events = () => within(thread()).getAllByRole('listitem')
const decision = () => screen.getByRole('region', { name: 'Status and decision' })
const press = async (name: string | RegExp, within_: HTMLElement = document.body) => {
  fireEvent.click(within(within_).getByRole('button', { name }))
  await settle()
}
const heading = () => screen.getByRole('heading', { level: 2 })
const box = () => screen.getByRole('textbox', { name: /^Message to / })
const key = async (k: string, target: Element = document.activeElement!) => {
  fireEvent.keyDown(target, { key: k })
  await settle()
}

describe('the Inbox in three columns, the layout jsdom keeps', () => {
  it('has the list, the item and Details', async () => {
    await renderInbox()
    expect(screen.getByRole('complementary', { name: 'Details' })).toBeInTheDocument()
  })
})

describe('the list', () => {
  it('has one row for each item, with its type, status, owner and what is new', async () => {
    await renderInbox()
    const walking = row('Walking through History')
    expect(walking).toHaveTextContent('Article')
    expect(walking).toHaveTextContent('In discussion')
    expect(walking).toHaveTextContent('Raju Hittalamani')
    expect(walking).toHaveTextContent('Unread')
    expect(walking).toHaveTextContent('3 new')
    expect(within(list()).getAllByRole('option', { name: /Walking through History/ })).toHaveLength(
      1,
    )
  })

  it('puts the owner and type first, then the title, the preview and one status chip', async () => {
    await renderInbox()
    expect(row('Materialities of Empire')).toHaveTextContent(
      /Lies T\. DefeverCourse.*Unread: Materialities of Empire.*In discussion/,
    )
    expect(row('مختبر الترجمة')).toHaveTextContent(/سارة السباعي\+1Course/)
  })

  it('leaves the owner out of the preview when the owner did the last thing', async () => {
    await renderInbox()
    expect(row("Dude Where's My Car")).toHaveTextContent('Asked to remove it from the site')
    expect(row("Dude Where's My Car")).not.toHaveTextContent('Raju Hittalamani asked')
    expect(row('Materialities of Empire')).toHaveTextContent('Yes. He leads session 3')
    expect(row('Materialities of Empire')).not.toHaveTextContent('Lies T. Defever: Yes')
    expect(row('Walking through History')).toHaveTextContent('Nadia edited it in the dashboard')
  })

  it('writes the age short, with the full time for a pointer and a screen reader', async () => {
    await renderInbox()
    const time = row("Dude Where's My Car").querySelector('time')!
    expect(time.querySelector('[aria-hidden="true"]')).toHaveTextContent(/^20h$/)
    expect(time.querySelector('.sr-only')).toHaveTextContent('20 hr. ago')
    expect(time.title).toMatch(/\d{4}.*\d{1,2}:\d{2}/)
    expect(time).toHaveAttribute('datetime')
  })

  it('writes applicants and updates in two lines, with no status chip', async () => {
    await renderInbox()
    const applicants = row('applicants wait for a decision')
    expect(applicants).toHaveTextContent('Applicants · the space lab · Writing Capitalism')
    expect(applicants.querySelector('[data-status]')).toBeNull()
    expect(row('New comment in CILAS community')).toHaveTextContent(/Update$/)
  })

  it('shows the waiting decision in the place of the status chip', async () => {
    await renderInbox()
    await openRow("Dude Where's My Car")
    expect(row("Dude Where's My Car").querySelector('[data-status="removal"]')).not.toBeNull()
    await press('Keep it published')
    const waiting = row("Dude Where's My Car")
    expect(waiting.querySelector('[data-status]')).toBeNull()
    expect(waiting).toHaveTextContent('Keeping it published')
    expect(waiting).toHaveTextContent('in 5 s')
  })

  it('says that this is a preview, with the title at the start and no count line', async () => {
    await renderInbox()
    expect(screen.getByText(/^Preview with sample data\. Nothing is saved\./)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Preview' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Inbox' })).not.toHaveClass('sr-only')
    expect(screen.queryByText(/\d+ open · \d+ unread/)).toBeNull()
  })

  it('has a header of type chips with their counts, which filter the list and clear again', async () => {
    await renderInbox()
    const types = screen.getByRole('group', { name: 'Type' })
    const chips = within(types).getAllByRole('button')
    expect(chips.map((chip) => chip.textContent)).toEqual([
      expect.stringMatching(/^Article \d+$/),
      expect.stringMatching(/^Course \d+$/),
      expect.stringMatching(/^Publication \d+$/),
      expect.stringMatching(/^Applicants \d+$/),
      expect.stringMatching(/^Update \d+$/),
    ])
    const all = within(list()).getAllByRole('option').length
    await press(/^Publication/, types)
    expect(within(types).getByRole('button', { name: /^Publication/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(within(list()).getAllByRole('option').length).toBeLessThan(all)
    await press(/^Publication/, types)
    expect(within(list()).getAllByRole('option')).toHaveLength(all)
  })

  it('switches from one type chip straight to another, without clearing the first', async () => {
    await renderInbox()
    const types = screen.getByRole('group', { name: 'Type' })
    await press(/^Publication/, types)
    await press(/^Article/, types)
    expect(within(types).getByRole('button', { name: /^Article/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(within(types).getByRole('button', { name: /^Publication/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })

  it('has two rows above the list: search and sort, then the tabs with their totals', async () => {
    await renderInbox()
    const tabs = screen.getByRole('group', { name: 'Views' })
    expect(
      within(tabs)
        .getAllByRole('button')
        .map((tab) => tab.textContent),
    ).toEqual([
      expect.stringMatching(/^All\d+$/),
      expect.stringMatching(/^Unread\d+$/),
      expect.stringMatching(/^Needs you\d+$/),
    ])
    expect(screen.getByRole('searchbox', { name: 'Search the inbox' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Newest' })).toBeInTheDocument()
    expect(
      within(screen.getByRole('region', { name: 'Inbox items' })).queryByRole('group', {
        name: 'Type',
      }),
    ).toBeNull()
  })

  it('shows only unread rows, or only what needs the viewer, under their tabs', async () => {
    await renderInbox()
    await press(/^Unread/)
    const unread = within(list()).getAllByRole('option')
    expect(unread.length).toBeGreaterThan(0)
    for (const entry of unread) expect(entry).toHaveTextContent('Unread:')
    await press(/^Needs you/)
    for (const entry of within(list()).getAllByRole('option')) {
      expect(entry).not.toHaveTextContent('Update')
      expect(entry).not.toHaveTextContent('Withdrawn')
    }
    await press(/^All/)
    expect(within(list()).getAllByRole('option').length).toBeGreaterThan(unread.length)
  })

  it('searches by title, owner and preview, keeps the totals, and Esc clears it', async () => {
    await renderInbox()
    const total = screen.getByRole('button', { name: /^All/ }).textContent
    const search = screen.getByRole('searchbox', { name: 'Search the inbox' })
    fireEvent.change(search, { target: { value: 'goessinger' } })
    await settle()
    expect(within(list()).getAllByRole('option')).toHaveLength(2)
    expect(screen.getByRole('button', { name: /^All/ }).textContent).toBe(total)
    fireEvent.change(search, { target: { value: 'nothing like this' } })
    await settle()
    expect(screen.getByText('No rows match these filters.')).toBeInTheDocument()
    await press('Clear filters')
    expect(search).toHaveValue('')
    fireEvent.change(search, { target: { value: 'pigeon' } })
    await settle()
    expect(within(list()).getAllByRole('option').length).toBeGreaterThan(0)
    fireEvent.keyDown(search, { key: 'Escape' })
    await settle()
    expect(search).toHaveValue('')
  })

  it('has no applicants and no count when their feed fails, and offers to try again', async () => {
    const { router } = await renderInbox({ scenario: 'error' })
    const alert = screen
      .getByText('Applicants did not load.')
      .closest<HTMLElement>('[role="status"]')!
    expect(alert).toHaveTextContent('The other rows are complete.')
    expect(within(list()).queryByRole('option', { name: /applicants/ })).toBeNull()
    await press('Try again', alert)
    expect(router.refreshes).toBe(1)
  })

  it('says that all is done when nothing waits, and shows the updates on request', async () => {
    await renderInbox({ scenario: 'empty' })
    expect(screen.getByText('All done')).toBeInTheDocument()
    expect(screen.queryByRole('listbox')).toBeNull()
    await press('Show updates')
    expect(within(list()).getAllByRole('option')).toHaveLength(2)
  })
})

describe('the thread', () => {
  it('opens with the New line above the first entry the reader has not seen', async () => {
    await renderInbox()
    await openRow('Walking through History')
    const lines = events()
    const at = lines.findIndex((line) => line.textContent === 'New')
    expect(lines[at + 1]).toHaveTextContent('Good point. I named the Core Course')
    expect(row('Walking through History')).not.toHaveTextContent('3 new')
    expect(heading()).toHaveFocus()
  })

  it('keeps a long change closed until the reader opens it', async () => {
    await renderInbox()
    await openRow('Materialities of Empire')
    const open = screen.getByRole('button', { name: /^Show changes: Details changed/ })
    expect(open).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('Thinking from the archive')).toBeNull()
    fireEvent.click(open)
    await settle()
    expect(open).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('Thinking from the archive')).toBeInTheDocument()
  })

  it('sends the message box with Ctrl+Enter and keeps focus in it', async () => {
    await renderInbox()
    await openRow('Materialities of Empire')
    const before = events().length
    box().focus()
    fireEvent.change(box(), { target: { value: 'Thank you. I read it today.' } })
    fireEvent.keyDown(box(), { key: 'Enter', ctrlKey: true })
    await settle()
    expect(events()).toHaveLength(before + 1)
    expect(events().at(-1)).toHaveTextContent('Thank you. I read it today.')
    expect(events().at(-1)).toHaveTextContent('You')
    expect(box()).toHaveValue('')
    expect(box()).toHaveFocus()
    expect(row('Materialities of Empire')).toHaveTextContent('You: Thank you. I read it today.')
  })

  it('keeps Send off until there are words, and the placeholder says who reads them', async () => {
    await renderInbox()
    await openRow('Materialities of Empire')
    const before = events().length
    const send = screen.getByRole('button', { name: 'Send' })
    expect(send).toBeDisabled()
    expect(box()).toHaveAttribute('placeholder', 'Write a message to Lies T. Defever')
    fireEvent.keyDown(box(), { key: 'Enter', ctrlKey: true })
    await settle()
    expect(events()).toHaveLength(before)
    fireEvent.change(box(), { target: { value: 'Words.' } })
    expect(send).toBeEnabled()
  })

  it('has no hint under an empty thread: the placeholder carries it', async () => {
    await renderInbox()
    await openRow('First Impressions of CILAS')
    expect(screen.queryByText(/No messages yet/)).toBeNull()
    expect(box()).toHaveAttribute('placeholder', 'Write the first message to Mai Osman')
  })

  it('writes each entry as a mark, the name and what happened, the age, then the body', async () => {
    await renderInbox()
    await openRow('Materialities of Empire')
    const message = events().find((entry) => entry.dataset.kind === 'message')!
    expect(message).toHaveTextContent(/Is Mostafa Taha leading/)
    expect(message.querySelector('time')).toHaveAttribute('title')
    const change = events().find((entry) => entry.dataset.kind === 'change')!
    expect(change).toHaveTextContent('Lies T. Defever sent version 2')
    const status = events().find((entry) => entry.dataset.outcome)
    expect(status).toBeUndefined()
  })

  it('shows the place of the item in the list, and moves with previous and next', async () => {
    await renderInbox()
    await openRow('Walking through History')
    const total = within(list()).getAllByRole('option').length
    const place = screen.getByText(new RegExp(`^\\d+ of ${total}$`))
    const at = Number(place.textContent!.split(' ')[0])
    await press('Next item')
    expect(screen.getByText(new RegExp(`^${at + 1} of ${total}$`))).toBeInTheDocument()
    await press('Previous item')
    expect(screen.getByText(`${at} of ${total}`)).toBeInTheDocument()
  })

  it('puts type, owner and status on one meta line under the title', async () => {
    await renderInbox()
    await openRow('Materialities of Empire')
    const meta = heading().nextElementSibling!
    expect(meta).toHaveTextContent(/Course.*Lies T\. Defever.*In discussion/)
    expect(meta.querySelector('[data-status="discussion"]')).not.toBeNull()
  })

  it('shows versions and edits only in the Details timeline, and jumps to one', async () => {
    await renderInbox()
    await openRow('Walking through History')
    const timeline = screen.getByRole('region', { name: 'Versions and edits' })
    const entries = within(timeline).getAllByRole('button')
    expect(entries).toHaveLength(4)
    expect(timeline).not.toHaveTextContent('Good point')
    fireEvent.click(within(timeline).getByRole('button', { name: /sent version 2/ }))
    await settle()
    expect(document.activeElement).toHaveTextContent('sent version 2')
    expect(thread()).toContainElement(document.activeElement as HTMLElement)
  })

  it('links to the document in the dashboard', async () => {
    await renderInbox()
    await openRow('Walking through History')
    expect(screen.getByRole('link', { name: 'Open in dashboard' })).toHaveAttribute(
      'href',
      '/admin/collections/articles/150',
    )
  })

  it('gives an update and the applicants no message box and no decision', async () => {
    await renderInbox()
    await openRow('applicants wait for a decision')
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.queryByRole('region', { name: 'Status and decision' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Open the applicants page' })).toHaveAttribute(
      'href',
      '/admin/applicants',
    )
    await openRow('New comment in CILAS community')
    expect(screen.queryByRole('textbox')).toBeNull()
    await press('Mark as unread')
    expect(screen.getByText('Marked as unread.')).toBeInTheDocument()
    expect(row('New comment in CILAS community')).toHaveTextContent('Unread')
  })
})

describe('decisions', () => {
  it('waits 5 s with Undo, then adds the status event and closes the item', async () => {
    vi.useRealTimers()
    vi.useFakeTimers()
    await renderInbox()
    await openRow('Walking through History')
    fireEvent.change(box(), { target: { value: 'A draft I did not send.' } })
    await press('Approve and publish')
    expect(within(decision()).getByRole('status')).toHaveTextContent('Publishing as Community')
    expect(within(decision()).getByRole('button', { name: 'Undo' })).toHaveFocus()
    expect(within(decision()).queryByRole('button', { name: 'Approve and publish' })).toBeNull()
    expect(row('Walking through History')).toHaveTextContent('Publishing as Community')
    expect(
      screen.getAllByRole('status').filter((node) => /Publishing/.test(node.textContent!)),
    ).toHaveLength(1)

    await settle(4000)
    expect(events().at(-1)).toHaveTextContent('Publishing as Community')
    await settle(1100)
    expect(events().at(-1)).toHaveTextContent('You approved and published it as Community')
    expect(decision()).toHaveTextContent('Published')
    expect(decision()).toHaveFocus()
    const closed = within(list()).getByRole('group', { name: /Closed this week/ })
    expect(closed).toHaveTextContent('Walking through History')
    expect(box()).toHaveValue('A draft I did not send.')
    expect(thread()).not.toHaveTextContent('A draft I did not send.')
  })

  it('Undo takes the decision back and puts focus on the primary button', async () => {
    await renderInbox()
    await openRow('Walking through History')
    const before = events().length
    fireEvent.click(screen.getByRole('radio', { name: 'Public' }))
    await press('Approve and publish')
    expect(within(decision()).getByRole('status')).toHaveTextContent('Publishing as Public')
    await press('Undo', decision())
    expect(within(decision()).getByRole('button', { name: 'Approve and publish' })).toHaveFocus()
    await settle(6000)
    expect(events()).toHaveLength(before)
    expect(screen.getByRole('radio', { name: 'Public' })).toBeChecked()
  })

  it('asks for a cycle before it publishes a course', async () => {
    await renderInbox()
    await openRow('مختبر الترجمة')
    await press('Approve and publish')
    const cycle = screen.getByRole('combobox', { name: 'Cycle' })
    expect(cycle).toHaveAttribute('aria-invalid', 'true')
    expect(cycle).toHaveFocus()
    expect(screen.getByRole('alert')).toHaveTextContent('Choose a cycle first.')
    expect(within(decision()).getByRole('status')).toBeEmptyDOMElement()
  })

  it('offers Remove and Keep for a removal request, and no tier', async () => {
    await renderInbox()
    await openRow("Dude Where's My Car")
    expect(within(decision()).queryByRole('radio')).toBeNull()
    expect(
      within(decision())
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Remove from the site', 'Keep it published'])
    await press('Keep it published')
    await settle(5100)
    expect(events().at(-1)).toHaveTextContent('You kept it published')
  })

  it('offers no tier for a publication', async () => {
    await renderInbox()
    await openRow('Translation as Education')
    expect(within(decision()).queryByRole('radio')).toBeNull()
    expect(
      within(decision()).getByRole('button', { name: 'Approve and publish' }),
    ).toBeInTheDocument()
  })

  it('lets an owner send a new version and withdraw, and shows no admin button', async () => {
    await renderInbox({ side: 'owner' })
    await openRow('Walking through History')
    expect(within(decision()).queryByRole('button', { name: 'Approve and publish' })).toBeNull()
    expect(decision()).toHaveTextContent('Your draft has 1 change since version 3.')
    await press('Send new version')
    expect(events().at(-1)).toHaveTextContent('You sent version 4')
    const send = within(decision()).getByRole('button', { name: 'Send new version' })
    expect(send).toHaveAttribute('aria-disabled', 'true')
    expect(send).toHaveAccessibleDescription(/^No changes since version 4/)
    await press('Withdraw')
    await settle(5100)
    expect(events().at(-1)).toHaveTextContent('You withdrew it')
  })
})

describe('keys', () => {
  const focusList = async () => {
    const selected = within(list()).getByRole('option', { selected: true })
    selected.focus()
    await settle()
    return selected
  }
  const selectedTitle = () =>
    within(list()).getByRole('option', { selected: true }).getAttribute('data-value')

  it('J and K move to the next and the previous row, with focus in the list', async () => {
    await renderInbox()
    await focusList()
    const first = selectedTitle()
    await key('j')
    expect(selectedTitle()).not.toBe(first)
    expect(within(list()).getByRole('option', { selected: true })).toHaveFocus()
    await key('k')
    expect(selectedTitle()).toBe(first)
  })

  it('J in the thread moves on and keeps focus on the title', async () => {
    await renderInbox()
    await openRow('Walking through History')
    const was = heading().textContent
    await key('j')
    expect(heading()).not.toHaveTextContent(was!)
    expect(heading()).toHaveFocus()
  })

  it('Enter opens the item and Esc goes back to its row', async () => {
    await renderInbox()
    const option = await focusList()
    await key('Enter')
    expect(heading()).toHaveFocus()
    await key('Escape')
    expect(option).toHaveFocus()
  })

  it('? shows the keys', async () => {
    await renderInbox()
    await focusList()
    await key('?')
    const dialog = await screen.findByRole('dialog', { name: 'Keys' }, { timeout: 15_000 })
    expect(dialog).toHaveTextContent('Next or previous item')
    expect(dialog).toHaveTextContent('never in a text field')
  })

  it('R writes a message and U undoes the waiting decision', async () => {
    await renderInbox()
    await openRow('Walking through History')
    await key('r')
    expect(box()).toHaveFocus()
    await press('Approve and publish')
    heading().focus()
    await key('u')
    expect(within(decision()).getByRole('status')).toBeEmptyDOMElement()
    expect(heading()).toHaveFocus()
  })

  it('no letter is a key while the reader types', async () => {
    await renderInbox()
    await openRow('Walking through History')
    box().focus()
    for (const letter of ['j', 'k', '?', 'r', 'i', 'u']) await key(letter)
    expect(heading()).toHaveTextContent('Walking through History')
    expect(box()).toHaveFocus()
    expect(screen.queryByRole('dialog')).toBeNull()
    await key('Escape')
    expect(within(list()).getByRole('option', { selected: true })).toHaveFocus()
  })

  it('no letter is a key outside the list and the item, or with a modifier', async () => {
    await renderInbox()
    await openRow('Walking through History')
    screen.getByRole('button', { name: 'Keys' }).focus()
    await key('j')
    heading().focus()
    fireEvent.keyDown(heading(), { key: 'j', ctrlKey: true })
    await settle()
    expect(heading()).toHaveTextContent('Walking through History')
  })
})

describe('in Arabic', () => {
  it('writes the list, the thread and the decision in Arabic', async () => {
    await renderInbox({ locale: 'ar' })
    const options = within(screen.getByRole('listbox', { name: 'عناصر الوارد' }))
    expect(options.getByRole('option', { name: /من يملكُ الخيل؟/ })).toHaveTextContent('مقال')
    fireEvent.click(options.getByRole('option', { name: /من يملكُ الخيل؟/ }))
    await settle()
    expect(screen.getByRole('button', { name: 'وافق وانشر' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'النسخ والتعديلات' })).toHaveTextContent('تغيير')
  })
})

describe('focus and state after a change', () => {
  it('Mark as unread keeps focus on the title of the update', async () => {
    await renderInbox()
    await openRow('New comment in CILAS community')
    await press('Mark as unread')
    expect(screen.queryByRole('button', { name: 'Mark as unread' })).toBeNull()
    expect(heading()).toHaveFocus()
  })

  it('a landing decision leaves focus alone when the reader has moved to another item', async () => {
    vi.useRealTimers()
    vi.useFakeTimers()
    await renderInbox()
    await openRow('Walking through History')
    await press('Approve and publish')
    await openRow('Materialities of Empire')
    const radio = screen.getByRole('radio', { name: 'Public' })
    radio.focus()
    await settle(6000)
    expect(radio).toHaveFocus()
  })

  it('Ctrl+Enter during composition is not a send, and Escape during composition stays in the box', async () => {
    await renderInbox()
    await openRow('Walking through History')
    fireEvent.change(box(), { target: { value: 'An unfinished word' } })
    box().focus()
    const before = events().length
    fireEvent.keyDown(box(), { key: 'Enter', ctrlKey: true, isComposing: true })
    fireEvent.keyDown(box(), { key: 'Escape', isComposing: true })
    await settle()
    expect(events()).toHaveLength(before)
    expect(box()).toHaveValue('An unfinished word')
    expect(box()).toHaveFocus()
  })

  it('Escape during composition does not clear the search', async () => {
    await renderInbox()
    const search = screen.getByRole('searchbox', { name: 'Search the inbox' })
    fireEvent.change(search, { target: { value: 'pigeon' } })
    fireEvent.keyDown(search, { key: 'Escape', isComposing: true })
    await settle()
    expect(search).toHaveValue('pigeon')
  })

  it('a search with no match closes the item and says why', async () => {
    await renderInbox()
    expect(document.querySelector('[data-inbox-focus="title"]')).not.toBeNull()
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search the inbox' }), {
      target: { value: 'nothing like this' },
    })
    await settle()
    expect(document.querySelector('[data-inbox-focus="title"]')).toBeNull()
    expect(screen.queryByRole('textbox', { name: /^Message to / })).toBeNull()
    expect(screen.queryByRole('complementary', { name: 'Details' })).toBeNull()
    expect(screen.getByText('No item to show. Change the search or the filters.')).toBeVisible()
  })

  it('shows the first item as read when the layout has room for it', async () => {
    await renderInbox()
    expect(within(list()).getByRole('option', { selected: true })).not.toHaveTextContent('Unread')
  })

  it('keeps an empty status region in the thread, ready for the words of a decision', async () => {
    await renderInbox()
    const itemColumn = screen.getByRole('region', { name: 'Open item' })
    const statuses = within(itemColumn).getAllByRole('status')
    expect(statuses.some((node) => node.textContent === '')).toBe(true)
  })
})

describe('what a decision writes', () => {
  it('Keep says that it kept the item, and the status is Published, not Approved', async () => {
    vi.useRealTimers()
    vi.useFakeTimers()
    await renderInbox()
    await openRow("Dude Where's My Car")
    await press('Keep it published')
    await settle(6000)
    expect(events().at(-1)).toHaveTextContent('You kept it published')
    expect(decision()).toHaveTextContent('Published')
    expect(decision()).not.toHaveTextContent('Approved and published')
  })

  it('a publication has no tier to show in Details', async () => {
    await renderInbox()
    await openRow('On the Emergence of Pigeon Towers')
    expect(screen.queryByText(/Live now/)).toBeNull()
    expect(within(decision()).queryByRole('radio')).toBeNull()
  })
})

describe('in Arabic, digits', () => {
  it('writes the number of each group in the digits of the page', async () => {
    await renderInbox({ locale: 'ar' })
    const arabicList = screen.getByRole('listbox')
    const groups = within(arabicList).getAllByRole('group')
    expect(groups.length).toBeGreaterThan(0)
    for (const group of groups) {
      expect(group.firstElementChild).toHaveTextContent(/\([٠-٩]+\)$/)
    }
  })
})

describe('the Details button where the column has room', () => {
  const toggle = () => screen.getByRole('button', { name: /^(Hide|Show) details$/ })
  const column = () => document.getElementById(toggle().getAttribute('aria-controls')!)!

  it('hides and shows the column, and says which it will do', async () => {
    window.localStorage.removeItem('portal.inbox.details-column')
    await renderInbox()
    expect(toggle()).toHaveAccessibleName('Hide details')
    expect(toggle()).toHaveAttribute('aria-expanded', 'true')
    expect(toggle()).toHaveAttribute('aria-controls', column().id)
    expect(toggle()).not.toHaveAttribute('aria-haspopup')
    await press('Hide details')
    expect(column()).not.toBeVisible()
    expect(toggle()).toHaveAccessibleName('Show details')
    expect(toggle()).toHaveAttribute('aria-expanded', 'false')
    expect(window.localStorage.getItem('portal.inbox.details-column')).toBe('hidden')
    await press('Show details')
    expect(column()).toBeVisible()
    expect(toggle()).toHaveAttribute('aria-expanded', 'true')
  })

  it('does the same from the I key, and remembers the choice for the next visit', async () => {
    window.localStorage.removeItem('portal.inbox.details-column')
    const first = await renderInbox()
    await openRow('Walking through History')
    await key('i')
    expect(column()).not.toBeVisible()
    first.unmount()
    await renderInbox()
    await settle()
    expect(column()).not.toBeVisible()
    await key('i', heading())
    expect(column()).toBeVisible()
  })
})
