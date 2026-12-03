import { describe, expect, it } from 'vitest'

import { REVIEW_STATES, type ReviewRequest, type ReviewState } from './review'
import {
  startedLive,
  threadStatusOf,
  threadWriteOf,
  type ChangeSource,
  type StateEvent,
  type StatusOutcome,
} from './thread-state'

const send: StateEvent = { kind: 'change', source: 'owner-send' }
const message: StateEvent = { kind: 'message' }
const status = (outcome: StatusOutcome) =>
  ({ kind: 'status', status: outcome }) satisfies StateEvent
const change = (source: ChangeSource) => ({ kind: 'change', source }) satisfies StateEvent

const statusOf = (events: StateEvent[], liveAtStart = false) =>
  threadStatusOf({ events, liveAtStart, liveTierAtStart: null })

describe('threadStatusOf', () => {
  it('an owner send gives Draft sent, and Edits sent on a live item', () => {
    expect(statusOf([send])).toBe('sent')
    expect(statusOf([send], true)).toBe('edits')
  })

  it('the first message after a send gives In discussion, which a new send does not end', () => {
    expect(statusOf([send, message])).toBe('discussion')
    expect(statusOf([send, message, send])).toBe('discussion')
    expect(statusOf([send, message, send, message], true)).toBe('discussion')
  })

  it('an internal note is no talk with the owner: it never moves the status', () => {
    const note: StateEvent = { kind: 'message', visibility: 'internal' }
    expect(statusOf([send, note])).toBe('sent')
    expect(statusOf([send, note], true)).toBe('edits')
    expect(statusOf([send, note, message])).toBe('discussion')
    expect(statusOf([send, { kind: 'message', visibility: 'public' }])).toBe('discussion')
  })

  it('a status event ends the discussion', () => {
    expect(statusOf([send, message, status('published')])).toBe('published')
    expect(statusOf([send, message, status('declined')])).toBe('declined')
    expect(statusOf([send, message, status('withdrawn')])).toBe('withdrawn')
    expect(statusOf([send, status('published'), send])).toBe('edits')
  })

  it('a removal request waits; keeping the item leaves it published, removing it takes it off', () => {
    expect(statusOf([change('removal-request')], true)).toBe('removal')
    expect(statusOf([change('removal-request'), status('kept')], true)).toBe('published')
    expect(statusOf([change('removal-request'), status('removed')], true)).toBe('removed')
    expect(statusOf([status('removed'), send])).toBe('sent')
  })

  it('a dashboard edit changes nothing, and no event gives the start', () => {
    expect(statusOf([change('dashboard-edit')], true)).toBe('published')
    expect(statusOf([])).toBe('sent')
    expect(statusOf([], true)).toBe('published')
  })

  it('a thread starts live when the first move leaves approved', () => {
    expect(startedLive('approved')).toBe(true)
    for (const state of [
      'draft',
      'submitted',
      'changes_requested',
      'rejected',
      null,
      undefined,
    ] as const) {
      expect(startedLive(state)).toBe(false)
    }
  })
})

const REQUESTS: (ReviewRequest | null)[] = [null, 'changes', 'removal']

describe('threadWriteOf: every move of the review table', () => {
  const move = (
    from: ReviewState,
    to: ReviewState,
    request: ReviewRequest | null = null,
    extra: { note?: string | null; byAdmin?: boolean } = {},
  ) =>
    threadWriteOf({
      from,
      to,
      request,
      note: extra.note ?? null,
      byAdmin: extra.byAdmin ?? true,
      tier: null,
    })

  it.each(
    REVIEW_STATES.flatMap((from) =>
      REVIEW_STATES.filter((to) => to !== from).flatMap((to) =>
        REQUESTS.map((request) => [from, to, request] as const),
      ),
    ),
  )('maps %s -> %s (request %s)', (from, to, request) => {
    const write = move(from, to, request)
    expect(['owner', 'admin']).toContain(write.side)
    if (to === 'submitted') expect(write).toMatchObject({ side: 'owner', kind: 'change' })
    if (to === 'approved') expect(write).toMatchObject({ side: 'admin', status: 'published' })
    if (to === 'changes_requested') expect(write).toMatchObject({ side: 'admin', kind: 'message' })
    if (to === 'rejected') expect(write).toMatchObject({ side: 'admin', kind: 'status' })
  })

  it('a submit is an owner change; a removal request is its own source', () => {
    expect(move('draft', 'submitted')).toEqual({
      side: 'owner',
      kind: 'change',
      source: 'owner-send',
    })
    expect(move('approved', 'submitted', 'removal')).toEqual({
      side: 'owner',
      kind: 'change',
      source: 'removal-request',
    })
  })

  it('"changes requested" is the admin message, with the trimmed note', () => {
    expect(move('submitted', 'changes_requested', null, { note: '  Shorten it.  ' })).toEqual({
      side: 'admin',
      kind: 'message',
      body: 'Shorten it.',
    })
    expect(move('submitted', 'changes_requested', null, { note: ' \n ' })).toMatchObject({
      body: null,
    })
  })

  it('a decline of a change is declined, of a removal request is kept', () => {
    expect(move('submitted', 'rejected', 'changes')).toMatchObject({ status: 'declined' })
    expect(move('submitted', 'rejected', null)).toMatchObject({ status: 'declined' })
    expect(move('submitted', 'rejected', 'removal', { note: 'Stays.' })).toMatchObject({
      status: 'kept',
      note: 'Stays.',
    })
  })

  it('the side of a move to draft follows the move, and the actor tells a removal from a withdrawal', () => {
    expect(move('submitted', 'draft', 'removal', { byAdmin: true })).toMatchObject({
      side: 'admin',
      status: 'removed',
    })
    expect(move('submitted', 'draft', 'removal', { byAdmin: false })).toMatchObject({
      side: 'owner',
      status: 'withdrawn',
    })
    expect(move('submitted', 'draft', 'changes', { byAdmin: false })).toMatchObject({
      side: 'owner',
      status: 'withdrawn',
    })
    expect(move('submitted', 'draft', 'changes', { byAdmin: true })).toMatchObject({
      side: 'owner',
      status: 'withdrawn',
    })
    expect(move('rejected', 'draft', 'changes', { byAdmin: false })).toMatchObject({
      side: 'owner',
      status: 'withdrawn',
    })
    expect(move('approved', 'draft')).toMatchObject({ side: 'admin', status: 'removed' })
  })
})
