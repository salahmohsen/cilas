import type { ReactNode } from 'react'
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ToastStack } from '@/components/arc/toast-stack/toast-stack'
import buttonStyles from '@/components/arc/button/button.module.css'

import { LiveRegion } from '@/portal/feedback/announce'
import { tabId } from '@/lib/realtime/stream-client'
import { isOpenStatus } from '@/lib/thread-state'
import type { LiveThreadEvent } from '@/lib/realtime/events'

// WARNING: keep this import: it builds the note dialog's chunk before a test waits for the dialog.
import './note-modal'
import { renderInbox, reviewer, stream, withReviewers, type Write } from './one-inbox.test-utils'
import type { InboxData, StatusEvent } from './types'

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
})
afterEach(async () => {
  // WARNING: run motion's queued frames on the fake clock, or its frame loop stays "scheduled" and no later test's overlay ever leaves.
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
const showTab = async (name: string) => {
  fireEvent.mouseDown(screen.getByRole('tab', { name }), { button: 0 })
  await settle()
}
const history = () => screen.getByRole('tabpanel', { name: 'History' })
const box = () => screen.getByRole('textbox', { name: /^Message to / })
const key = async (k: string, target: Element = document.activeElement!) => {
  fireEvent.keyDown(target, { key: k })
  await settle()
}
const asking = () => screen.getByRole('dialog')
const note = () => within(asking()).getByRole('textbox', { name: /^Note to the owner/ })
const holdButton = (name: string) => within(asking()).getByRole('button', { name })
const ask = async (move: string) => {
  fireEvent.pointerEnter(screen.getByRole('button', { name: move }))
  await settle()
  await press(move)
  await screen.findByRole('dialog')
  await settle()
}
const dialogGone = () =>
  vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: 3000 })
const hold = async (button: HTMLElement, ms = 1300) => {
  fireEvent.keyDown(button, { key: ' ' })
  await settle(ms)
  fireEvent.keyUp(button, { key: ' ' })
  await settle()
}
const refuse = async (move: 'Decline' | 'Keep it published', words: string) => {
  await ask(move)
  fireEvent.change(note(), { target: { value: words } })
  await hold(holdButton(move === 'Decline' ? 'Hold to reject' : 'Hold to keep it published'))
  await dialogGone()
}
const decisions = (writes: Write[]) => writes.filter(({ url }) => url.endsWith('/review'))
const marks = (writes: Write[]) => writes.filter(({ url }) => url === '/api/thread-reads/mark')

const newerCopy = (data: InboxData, documentId: number) => {
  const thread = Object.values(data.threads).find((item) => item.documentId === documentId)!
  const copy = { ...thread.decision.copy!, updatedAt: new Date().toISOString() }
  const next = { ...thread, decision: { ...thread.decision, copy } }
  return { ...data, threads: { ...data.threads, [thread.key]: next } } satisfies InboxData
}

const decided = (data: InboxData, documentId: number, event: Partial<StatusEvent>) => {
  const thread = Object.values(data.threads).find((item) => item.documentId === documentId)!
  const added: StatusEvent = {
    id: '5000',
    at: new Date().toISOString(),
    actor: data.viewer,
    kind: 'status',
    status: 'published',
    ...event,
  }
  const next = {
    ...thread,
    events: [...thread.events, added],
    lastReadEventId: added.id,
    decision: { ...thread.decision, copy: null, canWithdraw: false },
  }
  const status = added.status === 'kept' ? 'published' : added.status
  return {
    ...data,
    threads: { ...data.threads, [thread.key]: next },
    rows: data.rows.map((row) =>
      row.key === thread.key && row.nature === 'thread' ? { ...row, status, last: added } : row,
    ),
  } satisfies InboxData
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

  it.each(['en', 'ar'] as const)(
    'in %s keeps a thread closed 6 days ago under Closed this week, and one closed 8 days ago in the older group',
    async (locale) => {
      const day = 24 * 60 * 60 * 1000
      const ages = [6, 8]
      let titles: string[] = []
      await renderInbox({
        locale,
        shape: (data) => {
          const closed = data.rows.filter(
            (row) => row.nature === 'thread' && !isOpenStatus(row.status),
          )
          expect(closed.length).toBeGreaterThanOrEqual(ages.length)
          const aged = closed.slice(0, ages.length)
          titles = aged.map((row) => data.threads[row.key]!.title)
          const threads = { ...data.threads }
          aged.forEach((row, index) => {
            const at = new Date(Date.parse(data.now) - ages[index]! * day).toISOString()
            const thread = threads[row.key]!
            threads[row.key] = {
              ...thread,
              events: thread.events.map((event) => ({ ...event, at })),
            }
          })
          return {
            ...data,
            threads,
            rows: data.rows.filter((row) => !closed.includes(row) || aged.includes(row)),
          }
        },
      })
      const [recent, older] =
        locale === 'en'
          ? ['Closed this week', 'Closed earlier']
          : ['أُغلق هذا الأسبوع', 'أُغلق قبل ذلك']
      const groups = within(screen.getByRole('listbox')).getAllByRole('group')
      const groupOf = (label: string) =>
        groups.find((group) => group.textContent!.startsWith(label))!
      const week = groupOf(recent)
      const earlier = groupOf(older)
      expect(week).toHaveTextContent(titles[0]!)
      expect(week).not.toHaveTextContent(titles[1]!)
      expect(earlier).toHaveTextContent(titles[1]!)
      expect(earlier).not.toHaveTextContent(titles[0]!)
    },
  )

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
    expect(row('New comment in CILAS community')).toHaveTextContent(/New comment$/)
  })

  it('shows the waiting decision in the place of the status chip', async () => {
    await renderInbox()
    await openRow("Dude Where's My Car")
    expect(row("Dude Where's My Car").querySelector('[data-status="removal"]')).not.toBeNull()
    await refuse('Keep it published', 'It stays with us.')
    const waiting = row("Dude Where's My Car")
    expect(waiting.querySelector('[data-status]')).toBeNull()
    expect(waiting).toHaveTextContent('Keeping it published')
    expect(waiting).toHaveTextContent('in 5 s')
  })

  it('has no sample-data words, with the title in the path and its count beside it (taste T-025)', async () => {
    await renderInbox()
    await openRow('Walking through History')
    expect(document.body).not.toHaveTextContent(/Nothing is saved/)
    expect(screen.getByRole('heading', { level: 1, name: 'Inbox' })).not.toHaveClass('sr-only')
    expect(screen.getByText(/^\d+ open · \d+ unread$/)).toBeInTheDocument()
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

  it('shows versions and edits only in the History tab, and jumps to one', async () => {
    await renderInbox()
    await openRow('Walking through History')
    await showTab('History')
    const entries = within(history()).getAllByRole('button')
    expect(entries).toHaveLength(4)
    expect(history()).not.toHaveTextContent('Good point')
    for (const entry of entries) expect(entry).not.toHaveAttribute('aria-expanded')
    fireEvent.click(within(history()).getByRole('button', { name: /sent version 2/ }))
    await settle()
    expect(document.activeElement).toHaveTextContent('sent version 2')
    expect(thread()).toContainElement(document.activeElement as HTMLElement)
  })

  it('keeps the chosen tab of Details from item to item', async () => {
    await renderInbox()
    await openRow('Walking through History')
    expect(screen.getByRole('tab', { name: 'Details' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.queryByRole('tabpanel', { name: 'History' })).toBeNull()
    await showTab('History')
    await openRow('Translation as Education')
    expect(screen.getByRole('tab', { name: 'History' })).toHaveAttribute('aria-selected', 'true')
    expect(history()).toBeInTheDocument()
    expect(decision().compareDocumentPosition(screen.getByRole('tablist'))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
  })

  it('offers Preview and Edit side by side, Preview alone to a reviewer, and Edit alone for a publication', async () => {
    const view = await renderInbox()
    const group = () => screen.getByRole('group', { name: 'Open this item' })
    const edit = () => within(group()).queryByRole('link', { name: 'Edit (opens in a new tab)' })
    const names = () =>
      Array.from(group().querySelectorAll<HTMLElement>('[data-key]'), (part) => part.dataset.key)
    await openRow('Walking through History')
    expect(names()).toEqual(['preview', 'edit'])
    expect(within(group()).getByRole('button', { name: 'Preview' })).toBeInTheDocument()
    expect(edit()).toHaveTextContent('Edit')
    expect(edit()).toHaveAttribute('target', '_blank')
    expect(edit()).toHaveAttribute('rel', 'noopener')
    expect(group().querySelector('[aria-haspopup]')).toBeNull()
    expect(group().compareDocumentPosition(screen.getByRole('button', { name: /details$/i }))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )

    view.reload({
      ...view.data,
      threads: Object.fromEntries(
        Object.entries(view.data.threads).map(([key, thread]) => [
          key,
          { ...thread, links: { ...thread.links, dashboard: null } },
        ]),
      ),
    })
    await settle()
    expect(names()).toEqual(['preview'])

    view.reload(view.data)
    await openRow('Translation as Education')
    expect(names()).toEqual(['edit'])
    expect(edit()).toHaveAttribute('href', '/admin/collections/publications/3670')
    expect(group().querySelector('[aria-haspopup]')).toBeNull()
  })

  it('gives an update and the applicants no message box and no decision', async () => {
    await renderInbox()
    await openRow('applicants wait for a decision')
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.queryByRole('region', { name: 'Status and decision' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Open the applicants page' })).toHaveAttribute(
      'href',
      '/en/tower/applicants',
    )
    await openRow('New comment in CILAS community')
    expect(screen.queryByRole('textbox')).toBeNull()
    await press('Mark as unread')
    expect(screen.getByText('Marked as unread.')).toBeInTheDocument()
    expect(row('New comment in CILAS community')).toHaveTextContent('Unread')
  })
})

const TIER = /^(Publish as|Tier)$/
const tierSelect = () => within(decision()).getByRole('combobox', { name: TIER })

const chooseTier = async (name: string) => {
  fireEvent.click(tierSelect())
  await settle()
  fireEvent.click(screen.getByRole('option', { name }))
  await settle()
}

describe('decisions', () => {
  it('sends nothing before the undo window ends, then one POST to the review endpoint', async () => {
    const { writes, router, data, reload } = await renderInbox()
    await openRow('Walking through History')
    const thread_ = Object.values(data.threads).find(({ documentId }) => documentId === 150)!
    fireEvent.change(box(), { target: { value: 'A draft I did not send.' } })
    await press('Approve and publish')
    expect(within(decision()).getByRole('status')).toHaveTextContent('Publishing as Community')
    expect(decision()).toHaveTextContent(/Approved and published by you, \w+ \d+, \d{4}/)
    expect(within(decision()).getByRole('button', { name: 'Undo' })).toHaveFocus()
    expect(within(decision()).queryByRole('button', { name: 'Approve and publish' })).toBeNull()
    expect(within(decision()).queryByRole('combobox', { name: TIER })).toBeNull()
    expect(row('Walking through History')).toHaveTextContent('Publishing as Community')
    expect(events().at(-1)).toHaveTextContent('Publishing as Community')

    await settle(4000)
    expect(decisions(writes)).toEqual([])
    await settle(1100)
    expect(decisions(writes)).toEqual([
      {
        url: '/api/articles/150/review',
        body: {
          to: 'approved',
          note: null,
          tier: 'community',
          updatedAt: thread_.decision.copy!.updatedAt,
        },
      },
    ])
    expect(within(decision()).queryByRole('button', { name: 'Undo' })).toBeNull()
    expect(decision()).toHaveTextContent('Approved and published by you')
    expect(decision()).toHaveFocus()
    expect(router.refreshes).toBeGreaterThan(0)

    reload(decided(data, 150, { tier: 'community' }))
    await settle()
    expect(events().at(-1)).toHaveTextContent('You approved and published it as Community')
    expect(decision()).toHaveTextContent('Approved and published by you')
    expect(within(decision()).queryByRole('button')).toBeNull()
    const closed = within(list()).getByRole('group', { name: /Closed this week/ })
    expect(closed).toHaveTextContent('Walking through History')
    expect(box()).toHaveValue('A draft I did not send.')
    expect(thread()).not.toHaveTextContent('A draft I did not send.')
  })

  it('Undo within the window sends nothing and puts focus on the primary button', async () => {
    const { writes } = await renderInbox()
    await openRow('Walking through History')
    const before = events().length
    await chooseTier('Public')
    await press('Approve and publish')
    expect(within(decision()).getByRole('status')).toHaveTextContent('Publishing as Public')
    await press('Undo', decision())
    expect(within(decision()).getByRole('button', { name: 'Approve and publish' })).toHaveFocus()
    await settle(6000)
    expect(decisions(writes)).toEqual([])
    expect(events()).toHaveLength(before)
    expect(tierSelect()).toHaveTextContent('Public')
  })

  it('Decline is a danger button that opens a dialog naming the document', async () => {
    await renderInbox()
    await openRow('Walking through History')
    const decline = within(decision()).getByRole('button', { name: 'Decline' })
    expect(decline.className).toContain(buttonStyles.danger)
    expect(decline).toHaveAttribute('aria-haspopup', 'dialog')
    expect(within(decision()).queryByRole('textbox')).toBeNull()
    await ask('Decline')
    expect(asking()).toHaveAccessibleName('Decline')
    expect(asking()).toHaveAccessibleDescription(
      /^Are you sure you want to reject "Walking through History.*"\?$/,
    )
    expect(note()).toBeRequired()
    expect(note()).toHaveFocus()
  })

  it('holds to reject only with a note, then sends it through the undo window', async () => {
    const { writes } = await renderInbox()
    await openRow('Walking through History')
    await ask('Decline')
    expect(holdButton('Hold to reject')).toBeDisabled()
    fireEvent.change(note(), { target: { value: '   ' } })
    expect(holdButton('Hold to reject')).toBeDisabled()
    fireEvent.change(note(), { target: { value: 'It needs a source.' } })
    await hold(holdButton('Hold to reject'), 300)
    expect(asking()).toBeInTheDocument()
    expect(screen.queryByText('Declined by you')).toBeNull()
    await hold(holdButton('Hold to reject'))
    await dialogGone()
    await settle()
    expect(heading()).toHaveFocus()
    expect(decision()).toHaveTextContent('Declined by you')
    expect(decisions(writes)).toEqual([])
    await settle(5100)
    expect(decisions(writes)[0]!.body).toMatchObject({
      to: 'rejected',
      note: 'It needs a source.',
    })
    expect(decisions(writes)[0]!.body).not.toHaveProperty('tier')
  })

  it('closing the dialog sends nothing, keeps the note and returns to Decline', async () => {
    const { writes } = await renderInbox()
    await openRow('Walking through History')
    const decline = within(decision()).getByRole('button', { name: 'Decline' })
    decline.focus()
    await ask('Decline')
    fireEvent.change(note(), { target: { value: 'Half a thought' } })
    fireEvent.keyDown(note(), { key: 'Escape' })
    await dialogGone()
    await settle()
    expect(decline).toHaveFocus()
    await ask('Decline')
    expect(note()).toHaveValue('Half a thought')
    await settle(6000)
    expect(decisions(writes)).toEqual([])
  })

  it('takes the question away when a newer copy arrives', async () => {
    const { data, reload, writes } = await renderInbox()
    await openRow('Walking through History')
    await ask('Decline')
    const documentId = Object.values(data.threads).find(({ title }) =>
      title.startsWith('Walking through History'),
    )!.documentId
    reload(newerCopy(data, documentId))
    await dialogGone()
    await settle(6000)
    expect(decisions(writes)).toEqual([])
  })

  it('asks in a bottom sheet on a phone, with a translated grabber', async () => {
    const { writes } = await renderInbox({ phone: true })
    await openRow('Walking through History')
    await ask('Decline')
    expect(within(asking()).getByRole('button', { name: 'Collapse details' })).toBeInTheDocument()
    fireEvent.change(note(), { target: { value: 'It needs a source.' } })
    await hold(holdButton('Hold to reject'))
    await dialogGone()
    await settle(5600)
    expect(decisions(writes)[0]!.body).toMatchObject({ to: 'rejected' })
  })

  it('asks in Arabic, from the right', async () => {
    await renderInbox({ locale: 'ar' })
    fireEvent.click(screen.getByRole('option', { name: /Walking through History/ }))
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'ارفض' }))
    await screen.findByRole('dialog')
    expect(asking()).toHaveAccessibleDescription(/^هل تريد فعلاً رفض «/)
    expect(within(asking()).getByRole('button', { name: 'اضغط مطوّلاً للرفض' })).toBeInTheDocument()
  })

  it('asks for a cycle before it publishes a course, and sends its id', async () => {
    const { writes } = await renderInbox()
    await openRow('مختبر الترجمة')
    await press('Approve and publish')
    const cycle = screen.getByRole('combobox', { name: 'Cycle' })
    expect(cycle).toHaveAttribute('aria-invalid', 'true')
    expect(cycle).toHaveFocus()
    expect(screen.getByRole('alert')).toHaveTextContent('Choose a cycle first.')
    expect(within(decision()).getByRole('status')).toBeEmptyDOMElement()
    fireEvent.click(cycle)
    await settle()
    fireEvent.click(screen.getByRole('option', { name: 'Autumn cycle (sample)' }))
    await settle()
    await press('Approve and publish')
    await settle(5100)
    expect(decisions(writes)[0]!.body).toMatchObject({ to: 'approved', cycle: 2 })
  })

  it('offers Remove and Keep for a removal request, and no tier', async () => {
    const { writes } = await renderInbox()
    await openRow("Dude Where's My Car")
    expect(within(decision()).queryByRole('combobox', { name: TIER })).toBeNull()
    expect(
      within(decision())
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Remove from the site', 'Keep it published'])
    await press('Remove from the site')
    expect(decision()).toHaveTextContent('Removed from the site by you')
    await settle(5100)
    expect(decisions(writes)[0]!.body).toMatchObject({ to: 'draft', note: null })
  })

  it('Keep sends a refusal of the removal, and the decided item says it was kept', async () => {
    const { writes, data, reload } = await renderInbox()
    await openRow("Dude Where's My Car")
    const documentId = Object.values(data.threads).find(({ title }) =>
      title.startsWith("Dude Where's"),
    )!.documentId
    await refuse('Keep it published', 'It stays with us.')
    await settle(5100)
    expect(decisions(writes)[0]!.body).toMatchObject({
      to: 'rejected',
      note: 'It stays with us.',
    })
    reload(decided(data, documentId, { status: 'kept' }))
    await settle()
    expect(decision()).toHaveTextContent('Kept published by you')
    expect(decision()).not.toHaveTextContent('Approved and published')
  })

  it('says who decided, on a thread that was decided before this visit', async () => {
    const { data, reload } = await renderInbox()
    await openRow('Walking through History')
    const other = { id: 'person-9', name: 'Nadia', side: 'admin' as const }
    reload(decided(data, 150, { status: 'declined', actor: other }))
    await settle()
    expect(decision()).toHaveTextContent(/Declined by Nadia, \w+ \d+, \d{4}/)
  })

  it('says why a stale decision was refused, loads again, and takes the next one', async () => {
    const { writes, router, data, reload } = await renderInbox({
      reply: async () => Response.json({ error: 'stale' }, { status: 409 }),
    })
    await openRow('Walking through History')
    await press('Approve and publish')
    await settle(5100)
    expect(within(decision()).getByRole('alert')).toHaveTextContent('This changed while you')
    expect(router.refreshes).toBeGreaterThan(0)
    reload(newerCopy(data, 150))
    await settle()
    expect(within(decision()).getByRole('alert')).toHaveTextContent('This changed while you')
    await press('Approve and publish')
    await settle(5100)
    expect(decisions(writes)).toHaveLength(2)
  })

  it("shows the server's words for a decision it refused", async () => {
    await renderInbox({
      reply: async () =>
        Response.json({ error: 'Set up registration on the cycle first.' }, { status: 400 }),
    })
    await openRow('Walking through History')
    await press('Approve and publish')
    await settle(5100)
    expect(within(decision()).getByRole('alert')).toHaveTextContent(
      'Set up registration on the cycle first.',
    )
  })

  it('says that a decision was not saved, and tries it again', async () => {
    let fail = true
    const { writes } = await renderInbox({
      reply: async () => (fail ? new Response(null, { status: 500 }) : Response.json({ ok: true })),
    })
    await openRow('Walking through History')
    await press('Approve and publish')
    await settle(5100)
    expect(decision()).toHaveTextContent('Not saved.')
    fail = false
    await press('Try again', decision())
    await settle()
    expect(decisions(writes)).toHaveLength(2)
  })

  it('offers no tier for a publication', async () => {
    const { writes } = await renderInbox()
    await openRow('Translation as Education')
    expect(within(decision()).queryByRole('combobox', { name: TIER })).toBeNull()
    await press('Approve and publish')
    await settle(5100)
    expect(decisions(writes)[0]!.body).not.toHaveProperty('tier')
  })
})

describe("an owner's moves", () => {
  it('sends a new version and withdraws through the owner action, with no admin button', async () => {
    const moves: object[] = []
    const act = async (move: object) => {
      moves.push(move)
      return { ok: true } as const
    }
    const { writes } = await renderInbox({ side: 'owner', act })
    await openRow('Walking through History')
    expect(within(decision()).queryByRole('button', { name: 'Approve and publish' })).toBeNull()
    expect(within(decision()).queryByRole('textbox')).toBeNull()
    expect(decision()).toHaveTextContent('Your draft has 1 change since version 3.')
    await press('Send new version')
    expect(moves.at(-1)).toEqual({ collection: 'articles', id: 150, move: 'send' })
    await press('Withdraw')
    expect(moves.at(-1)).toEqual({ collection: 'articles', id: 150, move: 'withdraw' })
    expect(decisions(writes)).toEqual([])
  })

  it('says why a move did not go through', async () => {
    await renderInbox({
      side: 'owner',
      act: async () => ({ ok: false, reason: 'decided' }),
    })
    await openRow('Walking through History')
    await press('Withdraw')
    expect(within(decision()).getByRole('alert')).toHaveTextContent('An admin decided this first.')
  })

  it('names what a send still needs', async () => {
    await renderInbox({
      side: 'owner',
      act: async () => ({ ok: false, reason: 'incomplete', missing: ['description', 'syllabus'] }),
    })
    await openRow('Walking through History')
    await press('Send new version')
    expect(within(decision()).getByRole('alert')).toHaveTextContent(
      'Not sent. Add a description and a session in the dashboard, then try again.',
    )
  })
})

describe('messages', () => {
  const send = async (words: string) => {
    fireEvent.change(box(), { target: { value: words } })
    await press('Send')
  }

  it('shows the message at once, marked sending, then as the saved event', async () => {
    let answer: (response: Response) => void = () => {}
    const { writes } = await renderInbox({
      reply: (write) =>
        write.url.endsWith('/message')
          ? new Promise<Response>((resolve) => (answer = resolve))
          : Promise.resolve(Response.json({})),
    })
    await openRow('Walking through History')
    const before = events().length
    await send('  I read it today.  ')
    expect(box()).toHaveValue('')
    expect(events()).toHaveLength(before + 1)
    expect(events().at(-1)).toHaveTextContent('I read it today.')
    expect(events().at(-1)).toHaveTextContent('Sending')
    expect(writes.filter(({ url }) => url.endsWith('/message'))).toEqual([
      { url: '/api/thread-events/message', body: { article: 150, body: 'I read it today.' } },
    ])

    answer(
      Response.json(
        { doc: { id: 812, at: new Date().toISOString(), body: 'I read it today.' } },
        { status: 201 },
      ),
    )
    await settle()
    expect(events()).toHaveLength(before + 1)
    expect(events().at(-1)).not.toHaveTextContent('Sending')
    expect(row('Walking through History')).toHaveTextContent('You: I read it today.')
  })

  it('keeps the words and says so when the message does not save', async () => {
    await renderInbox({
      reply: async (write) =>
        write.url.endsWith('/message') ? new Response(null, { status: 500 }) : Response.json({}),
    })
    await openRow('Walking through History')
    const before = events().length
    await send('Do not lose these words.')
    expect(events()).toHaveLength(before)
    expect(box()).toHaveValue('Do not lose these words.')
    expect(screen.getByRole('alert')).toHaveTextContent('Message not sent.')
  })
})

describe('read marks', () => {
  it('writes one mark for the newest event of an opened thread, and no more', async () => {
    const { writes, data, reload } = await renderInbox()
    await openRow('Walking through History')
    const thread_ = Object.values(data.threads).find(({ documentId }) => documentId === 150)!
    const mine = () => marks(writes).filter(({ body }) => body.article === 150)
    expect(mine()).toHaveLength(1)
    fireEvent.change(box(), { target: { value: 'typing renders, and writes nothing' } })
    await openRow('Materialities of Empire')
    await openRow('Walking through History')
    reload({ ...data, now: new Date().toISOString() })
    await settle()
    expect(mine()).toHaveLength(1)
    reload(decided(data, thread_.documentId, { id: '5001' } as Partial<StatusEvent>))
    await settle()
    expect(mine()).toHaveLength(2)
    expect(mine()[1]!.body).toEqual({ article: 150, event: 5001 })
  })

  it('writes no mark for a thread the reader has read', async () => {
    const { writes, data } = await renderInbox()
    const read = Object.values(data.threads).find(
      (item) => item.lastReadEventId === item.events.at(-1)!.id,
    )!
    await openRow(read.title)
    expect(marks(writes).filter(({ body }) => body[read.type] === read.documentId)).toEqual([])
  })
})

describe('new data', () => {
  it('keeps the open item, the filter and the words in the box', async () => {
    const { data, reload } = await renderInbox()
    await press(/^Course \d+$/)
    await openRow('Materialities of Empire')
    fireEvent.change(box(), { target: { value: 'Half a sentence' } })
    reload({ ...data, now: new Date().toISOString() })
    await settle()
    expect(heading()).toHaveTextContent('Materialities of Empire')
    expect(box()).toHaveValue('Half a sentence')
    expect(screen.getByRole('button', { name: /^Course \d+$/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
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
    await showTab('السجل')
    expect(screen.getByRole('tabpanel', { name: 'السجل' })).toHaveTextContent(/أرسل/)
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
    const tier = tierSelect()
    tier.focus()
    await settle(6000)
    expect(tier).toHaveFocus()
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

describe('the facts of an item', () => {
  it('shows no tier: the decision area alone names it', async () => {
    await renderInbox()
    await openRow('Materialities of Empire')
    const details = screen.getByRole('complementary', { name: 'Details' })
    expect(within(details).queryByText('Tier', { selector: 'dt' })).toBeNull()
    expect(within(details).queryByText(/live now|asked for/)).toBeNull()
    expect(tierSelect()).toHaveTextContent('Public')
  })

  it('writes the decided line in Arabic', async () => {
    const { data, reload } = await renderInbox({ locale: 'ar' })
    fireEvent.click(screen.getByRole('option', { name: /Walking through History/ }))
    await settle()
    reload(decided(data, 150, { status: 'published' }))
    await settle()
    expect(screen.getByRole('region', { name: 'الحالة والقرار' })).toHaveTextContent(
      'وافقت ونشرته أنت',
    )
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
    expect(column()).toHaveAttribute('inert')
    expect(column()).toHaveAttribute('aria-hidden', 'true')
    expect(column().firstElementChild).toHaveTextContent('History')
    expect(screen.queryByRole('complementary', { name: 'Details' })).toBeNull()
    expect(toggle()).toHaveAccessibleName('Show details')
    expect(toggle()).toHaveAttribute('aria-expanded', 'false')
    expect(window.localStorage.getItem('portal.inbox.details-column')).toBe('hidden')
    await press('Show details')
    expect(column()).not.toHaveAttribute('inert')
    expect(column()).not.toHaveAttribute('aria-hidden')
    expect(toggle()).toHaveAttribute('aria-expanded', 'true')
  })

  it('does the same from the I key, and remembers the choice for the next visit', async () => {
    window.localStorage.removeItem('portal.inbox.details-column')
    const first = await renderInbox()
    await openRow('Walking through History')
    await key('i')
    expect(column()).toHaveAttribute('inert')
    first.unmount()
    await renderInbox()
    await settle()
    expect(column()).toHaveAttribute('inert')
    await key('i', heading())
    expect(column()).not.toHaveAttribute('inert')
  })

  it('moves focus to its button when it closes over the focus', async () => {
    window.localStorage.removeItem('portal.inbox.details-column')
    await renderInbox()
    await openRow('Walking through History')
    await showTab('History')
    const entry = within(column()).getByRole('button', { name: /sent version 2/ })
    entry.focus()
    await key('i', entry)
    expect(column()).toHaveAttribute('inert')
    expect(document.activeElement).toBe(toggle())
  })
})

describe('a press on a History row', () => {
  const jumpWith = async (reducedMotion: boolean) => {
    await renderInbox({ reducedMotion })
    await openRow('Walking through History')
    const calls: unknown[] = []
    for (const entry of events()) {
      entry.querySelectorAll<HTMLElement>('[tabindex]').forEach((node) => {
        node.scrollIntoView = (options) => calls.push(options)
      })
      entry.scrollIntoView = (options) => calls.push(options)
    }
    Object.defineProperty(thread().closest('[tabindex="-1"]')!, 'scrollTop', {
      configurable: true,
      get: () => 0,
      set: (top: number) => calls.push({ top }),
    })
    await showTab('History')
    fireEvent.click(within(history()).getByRole('button', { name: /sent version 2/ }))
    await settle(1000)
    return calls
  }

  it('scrolls smoothly to the event, and nothing takes the thread back to its end', async () => {
    expect(await jumpWith(false)).toEqual([
      { behavior: 'smooth', block: 'center', inline: 'nearest' },
    ])
  })

  it('jumps at once for a reader who asks for no motion', async () => {
    expect(await jumpWith(true)).toEqual([{ behavior: 'auto', block: 'center', inline: 'nearest' }])
  })
})

describe('the people of a thread', () => {
  it('shows the owners and the reviewers under the title, once there is a reviewer', async () => {
    const view = await renderInbox()
    await openRow('Walking through History')
    expect(screen.queryByRole('group', { name: /in this thread/ })).toBeNull()
    view.reload(
      withReviewers(view.data, 'Walking through History', [
        reviewer('Mona Fathy', 41),
        reviewer('Omar Said', 42),
      ]),
    )
    await settle()
    const people = screen.getByRole('group', { name: '3 people in this thread' })
    expect(within(people).getByRole('img', { name: 'Raju Hittalamani' })).toBeInTheDocument()
    expect(within(people).getByRole('img', { name: 'Mona Fathy' })).toBeInTheDocument()
    expect(within(people).getByRole('img', { name: 'Omar Said' })).toBeInTheDocument()
  })
})

describe('live updates', () => {
  const WALKING = { collection: 'articles', document: 150 } as const
  const live = (event: Partial<LiveThreadEvent> = {}) =>
    ({
      id: 7001,
      at: new Date().toISOString(),
      kind: 'message',
      side: 'owner',
      actorName: 'Nadia',
      body: 'A live hello',
      whole: true,
      ...event,
    }) satisfies LiveThreadEvent
  const sinces = (writes: Write[]) =>
    writes.filter(({ url }) => url.startsWith('/api/portal/thread-since'))

  const layOut = ({ glides = false } = {}) => {
    const viewport = thread().closest<HTMLElement>('[tabindex="-1"]')!
    let top = 800
    let height = 1000
    Object.defineProperties(viewport, {
      scrollHeight: { configurable: true, get: () => height },
      clientHeight: { configurable: true, get: () => 200 },
      scrollTop: {
        configurable: true,
        get: () => top,
        set: (value: number) => {
          if (!glides) top = Math.min(value, height - 200)
        },
      },
    })
    return {
      grow: () => (height += 120),
      scroll: (to: number) => {
        top = to
        fireEvent.scroll(viewport)
      },
      get top() {
        return top
      },
    }
  }

  it('shows a message from another tab in the open thread and its row, and follows it at the bottom', async () => {
    await renderInbox()
    await openRow('Walking through History')
    const box_ = layOut()
    const before = events().length
    box_.grow()
    await stream.thread({ ...WALKING, self: false, event: live() })
    await settle()
    expect(events()).toHaveLength(before + 1)
    expect(events().at(-1)).toHaveTextContent('A live hello')
    expect(row('Walking through History')).toHaveTextContent('A live hello')
    expect(box_.top).toBe(920)
    expect(screen.queryByRole('button', { name: 'New messages' })).toBeNull()
  })

  it.each([
    { motion: 'no motion', reducedMotion: true, glides: false, moves: [0] },
    { motion: 'a smooth jump', reducedMotion: false, glides: true, moves: [850, 0] },
  ])(
    'shows New messages to a reader who went up after the view followed ($motion)',
    async ({ reducedMotion, glides, moves }) => {
      await renderInbox({ reducedMotion })
      await openRow('Walking through History')
      const box_ = layOut({ glides })
      box_.grow()
      await stream.thread({ ...WALKING, self: false, event: live() })
      await settle()
      for (const to of moves) box_.scroll(to)
      box_.grow()
      await stream.thread({ ...WALKING, self: false, event: live({ id: 7002, body: 'Again' }) })
      await settle()
      expect(box_.top).toBe(0)
      expect(screen.getByRole('button', { name: 'New messages' })).toBeVisible()
    },
  )

  it('stays where a reader scrolled up, shows New messages, and goes down when asked', async () => {
    const { writes } = await renderInbox()
    await openRow('Walking through History')
    const box_ = layOut()
    box_.scroll(100)
    await settle()
    const marked = marks(writes).length
    box_.grow()
    await stream.thread({ ...WALKING, self: false, event: live() })
    await settle()
    expect(box_.top).toBe(100)
    expect(marks(writes)).toHaveLength(marked)
    await press('New messages')
    expect(box_.top).toBe(920)
    box_.scroll(920)
    await settle()
    expect(screen.queryByRole('button', { name: 'New messages' })).toBeNull()
    expect(marks(writes).at(-1)?.body).toEqual({ article: 150, event: 7001 })
  })

  it('skips an event that this tab caused', async () => {
    const { router } = await renderInbox()
    await openRow('Walking through History')
    const before = events().length
    await stream.thread({
      ...WALKING,
      origin: tabId(),
      self: true,
      event: live({ kind: 'change' }),
    })
    await settle()
    expect(events()).toHaveLength(before)
    expect(router.refreshes).toBe(0)
  })

  it('reads the page again for a change, a status and a thread it does not hold', async () => {
    const { router } = await renderInbox()
    await openRow('Walking through History')
    const before = events().length
    await stream.thread({
      ...WALKING,
      self: false,
      event: live({ kind: 'change', source: 'owner-send', whole: false }),
    })
    await settle()
    expect(events()).toHaveLength(before + 1)
    expect(router.refreshes).toBe(1)
    await stream.thread({ collection: 'articles', document: 999_999, self: false, event: live() })
    expect(router.refreshes).toBe(2)
  })

  it('reads a cut message, and an event too big for the stream, from the thread', async () => {
    const { writes } = await renderInbox({
      reply: async ({ url }) =>
        url.startsWith('/api/portal/thread-since')
          ? Response.json({
              events: [
                {
                  id: '7001',
                  at: new Date().toISOString(),
                  kind: 'message',
                  body: 'A live hello, all of it.',
                  actor: { id: 'other-0', name: 'Nadia', side: 'owner' },
                },
              ],
            })
          : Response.json({}),
    })
    await openRow('Walking through History')
    await stream.thread({ ...WALKING, self: false, event: live({ whole: false }) })
    await settle()
    expect(events().at(-1)).toHaveTextContent('A live hello, all of it.')
    expect(sinces(writes)).toHaveLength(1)
    expect(sinces(writes)[0]!.url).toMatch(/collection=articles&id=150&locale=en&at=.+&after=.+/)
    await stream.thread({ ...WALKING, self: false })
    await settle()
    expect(sinces(writes)).toHaveLength(2)
  })

  it('after a gap reads the open thread and the list again', async () => {
    const { writes, router } = await renderInbox()
    await openRow('Walking through History')
    await stream.open()
    expect(sinces(writes)).toHaveLength(0)
    await stream.open()
    await settle()
    expect(sinces(writes)).toHaveLength(1)
    expect(sinces(writes)[0]!.url).toContain('id=150')
    expect(router.refreshes).toBe(1)
  })
})

describe('the item in the address', () => {
  const itemOf = async (title: RegExp) => {
    const { data } = await renderInbox()
    const thread = Object.values(data.threads).find((item) => title.test(item.title))!
    cleanup()
    return thread.key.slice('review:'.length)
  }
  const COURSE = /Materialities of Empire/
  const ARTICLE = /Walking through History/
  const addressed = () => new URL(window.location.href).searchParams.get('item')

  it('opens the item a link names, over the first row', async () => {
    const item = await itemOf(ARTICLE)
    await renderInbox({ item })
    await settle()
    expect(heading()).toHaveTextContent(ARTICLE)
  })

  it('follows a link to another item while the Inbox is open, and keeps the pick after new data', async () => {
    const article = await itemOf(ARTICLE)
    const course = await itemOf(COURSE)
    const view = await renderInbox({ item: article })
    await settle()
    view.follow(course)
    await settle()
    expect(heading()).toHaveTextContent(COURSE)
    await openRow('Walking through History')
    expect(addressed()).toBe(article)
    view.reload(view.data)
    await settle()
    expect(heading()).toHaveTextContent(ARTICLE)
  })

  it('writes the picked item in the address', async () => {
    await renderInbox()
    await settle()
    expect(addressed()).toBeNull()
    await openRow('Walking through History')
    expect(addressed()).toMatch(/^articles:\d+$/)
  })

  it('shows the plain list for an item the viewer cannot see', async () => {
    await renderInbox({ item: 'articles:999999' })
    await settle()
    expect(row(/Walking through History/)).toBeInTheDocument()
    expect(screen.getAllByRole('option', { selected: true })).toHaveLength(1)
  })
})

describe('an Inbox whose one item is an unread update', () => {
  const onlyUpdate = (data: InboxData) => {
    const update = data.rows.find((candidate) => candidate.nature === 'update' && candidate.unread)!
    return { ...data, rows: [update], threads: {} } satisfies InboxData
  }

  it('keeps the update on screen once it counts as read, and after the reader opens it', async () => {
    await renderInbox({ shape: onlyUpdate })
    await settle()
    const [only] = within(list()).getAllByRole('option')
    fireEvent.click(only!)
    await settle()
    expect(screen.queryByText('All done')).toBeNull()
    expect(within(list()).getAllByRole('option')).toHaveLength(1)
    expect(screen.getByRole('region', { name: 'Open item' })).toContainElement(heading())
  })
})

describe('the updates of the list', () => {
  const UPDATE = 'New comment in CILAS community'
  const patches = (writes: Write[]) =>
    writes.filter(({ url }) => url.startsWith('/api/notifications/'))

  it('marks the notification read when the update is opened, and unread again on request', async () => {
    const { writes } = await renderInbox()
    await openRow(UPDATE)
    expect(patches(writes)).toHaveLength(1)
    expect(patches(writes)[0]).toMatchObject({
      url: expect.stringMatching(/^\/api\/notifications\/\d+$/),
      body: { read_at: expect.any(String) },
    })
    await press('Mark as unread')
    expect(patches(writes).at(-1)!.body).toEqual({ read_at: null })
  })

  it('reads the page again once for what another tab makes, reads or dismisses', async () => {
    const { router } = await renderInbox()
    await settle()
    const before = router.refreshes
    for (const op of ['created', 'updated', 'deleted'] as const) {
      await stream.note({ op, id: 77 })
      await settle(200)
    }
    expect(router.refreshes).toBe(before + 3)
    await stream.note({ op: 'updated', id: 77 })
    await stream.note({ op: 'updated', id: 78 })
    await settle(200)
    expect(router.refreshes).toBe(before + 4)
    await stream.note({ op: 'deleted', id: 77, origin: tabId() })
    await settle(200)
    expect(router.refreshes).toBe(before + 4)
  })

  const options = () => within(list()).getAllByRole('option')
  const live = () => document.querySelector('[data-portal-live]')!
  const withLiveRegion = (inbox: ReactNode) => (
    <main>
      <LiveRegion />
      {inbox}
    </main>
  )

  it('names who made an update', async () => {
    await renderInbox()
    await openRow(UPDATE)
    const item = screen.getByRole('region', { name: 'Open item' })
    expect(within(item).getByText('Raju Hittalamani')).toBeInTheDocument()
  })

  it('dismisses an update: it leaves, the next row takes focus, and the region says so', async () => {
    const { writes } = await renderInbox({
      frame: withLiveRegion,
      shape: (data) => ({
        ...data,
        rows: data.rows.filter((candidate) => candidate.nature === 'update'),
        threads: {},
      }),
    })
    await openRow(UPDATE)
    const before = options().length
    await press('Dismiss')
    await settle(100)
    expect(writes.at(-1)!.url).toMatch(/^\/api\/notifications\/\d+$/)
    expect(options()).toHaveLength(before - 1)
    expect(screen.queryByRole('option', { name: new RegExp(UPDATE) })).toBeNull()
    expect(options()[0]).toHaveFocus()
    expect(live()).toHaveTextContent('Update dismissed.')
    await press('Dismiss')
    await settle(100)
    expect(screen.getByRole('region', { name: 'Inbox items' })).toHaveFocus()
    expect(screen.getByText('All done')).toBeInTheDocument()
  })

  it('brings the update back and says so when the dismissal does not save', async () => {
    await renderInbox({
      reply: async () => new Response(null, { status: 500 }),
      frame: (inbox) => (
        <main>
          {inbox}
          <ToastStack label="Notifications" />
        </main>
      ),
    })
    await openRow(UPDATE)
    const before = options().length
    await press('Dismiss')
    await settle(100)
    expect(options()).toHaveLength(before)
    expect(row(UPDATE)).toBeInTheDocument()
    expect(screen.getByText('The update was not dismissed. Try again.')).toBeInTheDocument()
  })
})
