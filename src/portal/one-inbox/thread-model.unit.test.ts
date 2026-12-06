import { describe, expect, it } from 'vitest'

import { sendCount } from '@/lib/thread-state'

import { createFixtureSource } from './fixture-source'
import { sessionRequestsInbox } from './session-requests.fixture'
import {
  badgeCount,
  changeEvents,
  flatRows,
  groupRows,
  liveOf,
  movesFor,
  newLineEventId,
  NO_FILTER,
  startsOpen,
  statusOf,
  threadRow,
  unreadEvents,
} from './thread-model'
import type { Actor, ChangeEvent, InboxRow, StatusOutcome, ThreadEvent } from './types'

const NOW = '2036-03-04T12:00:00.000Z'

const anyText = (row: InboxRow) =>
  row.nature === 'thread' ? `${row.title} ${row.owners}` : row.key
const searchOf = (row: InboxRow) =>
  row.nature === 'thread'
    ? [row.title, ...row.owners, row.last.kind === 'message' ? row.last.body : ''].join(' ')
    : row.key
const owner: Actor = { id: 'owner:o', name: 'Owner', side: 'owner' }
const admin: Actor = { id: 'admin:a', name: 'Admin', side: 'admin' }

let n = 0
const base = (actor: Actor) => ({ id: `e${++n}`, at: '2036-01-01T00:00:00.000Z', actor })
const sendBy = (version: number) =>
  ({
    ...base(owner),
    kind: 'change',
    source: 'owner-send',
    version,
    parts: [{ op: 'title', lang: 'en', from: 'a', to: 'b' }],
  }) satisfies ChangeEvent
const say = (actor: Actor) =>
  ({ ...base(actor), kind: 'message', body: 'Hello' }) satisfies ThreadEvent
const decided = (status: StatusOutcome) =>
  ({
    ...base(admin),
    kind: 'status',
    status,
    ...(status === 'published' ? { tier: 'community' as const } : {}),
  }) satisfies ThreadEvent
const removalAsk: ThreadEvent = {
  ...base(owner),
  kind: 'change',
  source: 'removal-request',
  parts: [{ op: 'removal', reason: 'Please.' }],
}
const dashboardEdit: ThreadEvent = {
  ...base(admin),
  kind: 'change',
  source: 'dashboard-edit',
  parts: [{ op: 'title', lang: 'en', from: 'a', to: 'b' }],
}
const of = (events: ThreadEvent[], live = false) => ({
  events,
  liveAtStart: live,
  liveTierAtStart: live ? ('public' as const) : null,
})

describe('statusOf', () => {
  it.each([
    ['a first send', of([sendBy(1)]), 'sent'],
    ['a send on a live item', of([sendBy(1)], true), 'edits'],
    ['a message after a send', of([sendBy(1), say(admin)]), 'discussion'],
    ['a new version during the talk', of([sendBy(1), say(admin), sendBy(2)]), 'discussion'],
    ['an admin edit in the dashboard', of([sendBy(1), dashboardEdit]), 'sent'],
    ['an approval', of([sendBy(1), decided('published')]), 'published'],
    ['a message after the approval', of([decided('published'), say(owner)]), 'published'],
    ['a new version after the approval', of([sendBy(1), decided('published'), sendBy(2)]), 'edits'],
    ['a removal request', of([removalAsk], true), 'removal'],
    ['a message on a removal request', of([removalAsk, say(admin)], true), 'removal'],
    ['a kept item', of([removalAsk, decided('kept')], true), 'published'],
    ['a removed item', of([removalAsk, decided('removed')], true), 'removed'],
    ['a declined item', of([sendBy(1), decided('declined')]), 'declined'],
    ['a withdrawn item', of([sendBy(1), decided('withdrawn')]), 'withdrawn'],
  ])('%s gives %s', (_label, thread, status) => {
    expect(statusOf(thread)).toBe(status)
  })

  it('knows the tier the site shows after each decision', () => {
    expect(liveOf(of([sendBy(1), decided('published')]))).toEqual({
      live: true,
      tier: 'community',
    })
    expect(liveOf(of([removalAsk, decided('removed')], true))).toEqual({
      live: false,
      tier: null,
    })
  })
})

describe('unread and the New line', () => {
  const events = [sendBy(1), say(admin), say(owner), say(admin)]

  it('counts what others did after the last read event', () => {
    expect(unreadEvents(events, events[1]!.id, admin).map((e) => e.id)).toEqual([events[2]!.id])
    expect(newLineEventId(events, events[1]!.id, admin)).toBe(events[2]!.id)
  })

  it('counts every event of others when nothing is read', () => {
    expect(unreadEvents(events, null, admin)).toHaveLength(2)
    expect(newLineEventId(events, null, owner)).toBe(events[1]!.id)
  })

  it('has no New line when all is read', () => {
    expect(newLineEventId(events, events[3]!.id, admin)).toBeNull()
  })

  it('numbers only the sends of the owner', () => {
    expect(sendCount([sendBy(1), dashboardEdit, sendBy(2), removalAsk])).toBe(2)
    expect(sendCount([say(admin)])).toBe(0)
  })
})

describe('the fixture inbox', () => {
  const load = (side: 'admin' | 'owner', scenario: 'normal' | 'empty' | 'error' = 'normal') =>
    createFixtureSource({
      locale: 'en',
      side,
      scenario,
      now: new Date(NOW),
    }).load()

  it('counts each open thread once for an admin, with no update and no applicants', async () => {
    const { rows } = await load('admin')
    const { open, closed, older } = groupRows(rows, NO_FILTER, anyText, NOW)
    const unreadClosed = [...closed, ...older].filter(
      (row) => row.nature === 'thread' && row.unread > 0,
    )
    const openThreads = open.filter((row) => row.nature === 'thread')
    expect(open.some((row) => row.nature === 'applicants')).toBe(true)
    expect(badgeCount(rows)).toBe(openThreads.length + unreadClosed.length)
    expect(rows.some((row) => row.nature === 'update' && row.unread)).toBe(true)
  })

  it('counts only unread items for an owner, who decides nothing', async () => {
    const { rows } = await load('owner')
    const unread = rows.filter((row) => row.nature === 'thread' && row.unread > 0)
    expect(badgeCount(rows)).toBe(unread.length)
    expect(rows.every((row) => row.nature !== 'applicants')).toBe(true)
  })

  it('gives one row for each thread, equal to the row its thread derives', async () => {
    const { rows, threads, viewer } = await load('admin')
    const threadRows = rows.filter((row) => row.nature === 'thread')
    expect(threadRows.map((row) => row.key).toSorted()).toEqual(Object.keys(threads).toSorted())
    for (const row of threadRows) expect(row).toEqual(threadRow(threads[row.key]!, viewer))
  })

  it('keeps the events of every thread in time order', async () => {
    const { threads } = await load('admin')
    for (const { events } of Object.values(threads)) {
      const times = events.map((event) => event.at)
      expect(times).toEqual(times.toSorted())
    }
  })

  it('has one part of every operation, so the preview shows each view', async () => {
    const { threads } = await load('admin')
    const ops = new Set(
      Object.values(threads).flatMap(({ events }) =>
        changeEvents(events).flatMap((event) => event.parts.map((part) => part.op)),
      ),
    )
    expect([...ops].toSorted()).toEqual(
      [
        'cover',
        'details',
        'order',
        'people',
        'removal',
        'sessions',
        'submission',
        'text',
        'title',
      ].toSorted(),
    )
  })

  it('has no applicants when their feed fails, and keeps the other rows', async () => {
    const data = await load('admin', 'error')
    expect(data.failed).toEqual(['applicants'])
    expect(data.rows.some((row) => row.nature === 'applicants')).toBe(false)
    expect(data.rows.some((row) => row.nature === 'thread')).toBe(true)
  })

  it('has nothing open and nothing unread when it is empty', async () => {
    const { rows } = await load('admin', 'empty')
    expect(badgeCount(rows)).toBe(0)
    expect(groupRows(rows, NO_FILTER, anyText, NOW).open).toEqual([])
    expect(groupRows(rows, { ...NO_FILTER, view: 'unread' }, anyText, NOW).updates).toEqual([])
  })
})

describe('the list under a filter', () => {
  const load = () => createFixtureSource({ locale: 'en', now: new Date(NOW) }).load()
  const keys = (rows: InboxRow[]) => rows.map((row) => row.key)

  it('finds a row by a word of its title, its owner or its latest event', async () => {
    const { rows } = await load()
    const found = (query: string) =>
      keys(flatRows(groupRows(rows, { ...NO_FILTER, query }, searchOf, NOW)))
    expect(found('pigeon towers')).toHaveLength(1)
    expect(found('GOESSINGER')).toHaveLength(2)
    expect(found('core course participants')).toEqual([])
    expect(found('  ')).toHaveLength(rows.length)
  })

  it('shows the tabs: unread rows, and what needs a decision', async () => {
    const { rows, viewer } = await load()
    const rowsOf = (view: 'all' | 'unread' | 'needs') =>
      flatRows(groupRows(rows, { ...NO_FILTER, view }, searchOf, NOW))
    expect(
      rowsOf('unread').every((row) => (row.nature === 'thread' ? row.unread > 0 : row.unread)),
    ).toBe(true)
    const needs = rowsOf('needs')
    expect(needs.length).toBeGreaterThan(0)
    expect(
      needs.every(
        (row) => row.nature === 'applicants' || (row.nature === 'thread' && row.waitsOnViewer),
      ),
    ).toBe(true)
    expect(rowsOf('all').length).toBe(rows.length)
    expect(viewer.side).toBe('admin')
  })

  it('keeps only one type, updates included', async () => {
    const { rows } = await load()
    const of = (type: 'course' | 'update') =>
      flatRows(groupRows(rows, { ...NO_FILTER, type }, searchOf, NOW))
    expect(of('course').every((row) => row.nature === 'thread' && row.type === 'course')).toBe(true)
    expect(of('update').every((row) => row.nature === 'update')).toBe(true)
  })

  it('keeps "Closed this week" to the last seven days, and the older closed rows after it', async () => {
    const { rows } = await load()
    const closed = rows.find(
      (row) => row.nature === 'thread' && !groupRows([row], NO_FILTER, anyText, row.at).open.length,
    )!
    const daysAgo = (days: number) => ({
      ...closed,
      key: `${closed.key}:${days}`,
      at: new Date(Date.parse(NOW) - days * 24 * 60 * 60 * 1000).toISOString(),
    })
    const groups = groupRows(
      [daysAgo(14), daysAgo(6), daysAgo(8), daysAgo(7)],
      NO_FILTER,
      anyText,
      NOW,
    )
    expect(keys(groups.closed)).toEqual([`${closed.key}:6`, `${closed.key}:7`])
    expect(keys(groups.older)).toEqual([`${closed.key}:8`, `${closed.key}:14`])
    expect(keys(flatRows(groups))).toEqual([
      `${closed.key}:6`,
      `${closed.key}:7`,
      `${closed.key}:8`,
      `${closed.key}:14`,
    ])
  })

  it('sorts each group by age, or with what needs the viewer first', async () => {
    const { rows } = await load()
    const open = (sort: 'newest' | 'oldest' | 'needs') =>
      groupRows(rows, { ...NO_FILTER, sort }, searchOf, NOW).open
    const newest = open('newest').map((row) => row.at)
    expect(newest).toEqual(newest.toSorted().toReversed())
    expect(open('oldest').map((row) => row.at)).toEqual(newest.toReversed())
    expect(open('needs')).toHaveLength(newest.length)
  })
})

describe('decisions and long changes', () => {
  it("offers the moves that the item's capability allows, whoever the viewer is", () => {
    const changes = { updatedAt: '2036-03-04T12:00:00.000Z', request: 'changes' as const }
    const decider = { canDecide: true, canWithdraw: false, copy: changes }
    const owner = { canDecide: false, canWithdraw: true, copy: changes }
    expect(movesFor('discussion', decider)).toEqual(['approve', 'decline'])
    expect(movesFor('removal', { ...decider, copy: { ...changes, request: 'removal' } })).toEqual([
      'remove',
      'keep',
    ])
    expect(movesFor('sent', owner)).toEqual(['withdraw'])
    expect(movesFor('sent', { ...owner, canWithdraw: false })).toEqual([])
    expect(movesFor('published', decider)).toEqual([])
    expect(movesFor('discussion', { ...decider, copy: null })).toEqual([])
  })

  it('counts a read open item only for a viewer who may decide it', async () => {
    const { threads, viewer } = await createFixtureSource({
      locale: 'en',
      now: new Date(NOW),
    }).load()
    const thread = Object.values(threads).find(({ type }) => type === 'article')!
    const sent = thread.events.slice(0, 1)
    const rowOf = (canDecide: boolean) =>
      threadRow(
        {
          ...thread,
          events: sent,
          lastReadEventId: sent[0]!.id,
          decision: { ...thread.decision, canDecide },
        },
        viewer,
      )
    expect(badgeCount([rowOf(true)])).toBe(1)
    expect(badgeCount([rowOf(false)])).toBe(0)
  })

  it('an open item waits on a reviewer until they approve the newest version', async () => {
    const { threads, viewer } = await createFixtureSource({
      locale: 'en',
      now: new Date(NOW),
    }).load()
    const thread = Object.values(threads).find(({ type }) => type === 'article')!
    const sent = [sendBy(1)]
    const rowOf = (initialApproval: { at: string; version: number } | null, events = sent) =>
      threadRow(
        {
          ...thread,
          events,
          lastReadEventId: events.at(-1)!.id,
          decision: {
            ...thread.decision,
            canDecide: false,
            canInitialApprove: true,
            initialApproval,
          },
        },
        viewer,
      )
    const at = '2036-03-04T10:00:00.000Z'
    expect(badgeCount([rowOf(null)])).toBe(1)
    expect(badgeCount([rowOf({ at, version: 1 })])).toBe(0)
    const resent = [sendBy(1), sendBy(2)]
    expect(badgeCount([rowOf({ at, version: 1 }, resent)])).toBe(1)
  })

  it('opens a short change and closes a long one', () => {
    expect(startsOpen(sendBy(1))).toBe(true)
    expect(
      startsOpen({ ...sendBy(1), parts: [{ op: 'submission' }, { op: 'removal', reason: 'x' }] }),
    ).toBe(false)
  })
})

describe('session requests in the list', () => {
  const { rows } = sessionRequestsInbox('en', new Date(NOW))
  const decided = rows.map((row) =>
    row.nature === 'sessions' && row.key === 'sessions:1'
      ? { ...row, request: { ...row.request, state: 'approved' as const } }
      : row,
  )
  const keys = (list: InboxRow[]) => list.map((row) => row.key)

  it('is open and needs a decision while it waits', () => {
    expect(keys(groupRows(rows, NO_FILTER, anyText, NOW).open)).toEqual(keys(rows))
    const needs = groupRows(rows, { ...NO_FILTER, view: 'needs' }, anyText, NOW)
    expect(keys(flatRows(needs))).toEqual(keys(rows))
  })

  it('closes once decided, and no longer needs one', () => {
    const { open, closed } = groupRows(decided, NO_FILTER, anyText, NOW)
    expect(keys(open)).toEqual(['sessions:2'])
    expect(keys(closed)).toEqual(['sessions:1'])
    const needs = groupRows(decided, { ...NO_FILTER, view: 'needs' }, anyText, NOW)
    expect(keys(flatRows(needs))).toEqual(['sessions:2'])
  })
})
