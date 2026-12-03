import { createLocalReq } from 'payload'
import type { PostgresAdapter } from '@payloadcms/db-postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { down, recopyReviewEvents, up } from '@/migrations/20261203_105609_one_inbox_live'
import { SEND_NEW_VERSION } from '@/lib/review'
import { startedLive, threadStatusOf, type StateEvent } from '@/lib/thread-state'
import { mockNetwork } from '../../../testing/msw-node.test-utils'
import { resendInbox } from '../../../testing/resend.test-utils'
import { seedReviewMoves } from '../../../testing/review-moves.fixture'
import { scratchPayload } from '../../../testing/scratch-database.test-utils'

mockNetwork(resendInbox().handler)

type Scratch = Awaited<ReturnType<typeof scratchPayload>>
type Seed = Awaited<ReturnType<typeof seedReviewMoves>>
type Row = Record<string, unknown>
type Db = Parameters<typeof recopyReviewEvents>[0]

const DOCUMENT_ID = 'coalesce(article_id, course_id, publication_id)'

describe('one inbox live: re-copy of missed review events', () => {
  let scratch: Scratch
  let seed: Seed

  const query = async (statement: string) =>
    (await scratch.payload.db.pool.query(statement)).rows as Row[]
  const db = () => scratch.payload.db.drizzle as unknown as Db

  const threadRows = () =>
    query(`select article_id, publication_id, at, actor_id, side, kind, body, status, note, source,
      version, tier from thread_events order by at, ${DOCUMENT_ID}, kind`)

  const statuses = async () => {
    const found: Record<string, unknown> = {}
    for (const { table, id } of seed.documents) {
      const [row] = await query(`select thread_status from ${table} where id = ${id}`)
      found[`${table}:${id}`] = row!.thread_status
    }
    return found
  }

  const ruleStatuses = async () => {
    const found: Record<string, unknown> = {}
    for (const { table, column, id } of seed.documents) {
      const events = await query(
        `select kind, source, status from thread_events where ${column} = ${id} order by at, id`,
      )
      const [first] = await query(
        `select "from" from review_events where ${column} = ${id} order by at, id limit 1`,
      )
      found[`${table}:${id}`] = threadStatusOf({
        events: events as unknown as StateEvent[],
        liveAtStart: startedLive(first?.from as never),
        liveTierAtStart: null,
      })
    }
    return found
  }

  const loseThreadRows = async () => {
    const lost = await query(
      `delete from thread_events
        where (id % 2 = 0 or article_id = ${seed.documents[0]!.id} or publication_id is not null)
          and kind <> 'reviewer' and source is distinct from 'dashboard-edit'
        returning ${DOCUMENT_ID} as document, article_id, publication_id`,
    )
    for (const row of lost) {
      const table = row.publication_id ? 'publications' : 'articles'
      await scratch.payload.db.pool.query(`update ${table} set thread_status = null where id = $1`, [
        row.document,
      ])
    }
    return lost.length
  }

  beforeAll(async () => {
    scratch = await scratchPayload()
    seed = await seedReviewMoves(scratch.payload)
    const { admin, owner, sent, uniq } = seed
    const { payload } = scratch
    await payload.update({
      collection: 'articles',
      id: sent,
      data: { review: { status: 'submitted' } } as never,
      user: owner,
      overrideAccess: false,
      context: { [SEND_NEW_VERSION]: true },
    })
    await payload.update({
      collection: 'articles',
      id: sent,
      data: { title: uniq('one-inbox-dashboard-edit') },
      user: admin,
      overrideAccess: false,
    })
    await payload.create({
      collection: 'thread-events',
      data: {
        article: sent,
        at: new Date().toISOString(),
        actor: admin.id,
        side: 'admin',
        kind: 'reviewer',
        reviewer_move: 'assigned',
        reviewer: owner.id,
      } as never,
      overrideAccess: true,
    })
  })
  afterAll(async () => {
    await scratch?.destroy()
  })

  it('copies each missed row as the hook wrote it, and a second run copies none', async () => {
    const written = await threadRows()
    const hookStatuses = await statuses()
    expect(written.some((row) => row.kind === 'reviewer')).toBe(true)
    expect(written.some((row) => row.source === 'dashboard-edit')).toBe(true)
    const [resends] = await query(
      `select count(*)::int as n from review_events where "from"::text = "to"::text`,
    )
    expect(resends!.n).toBe(1)

    const lost = await loseThreadRows()
    expect(lost).toBeGreaterThan(10)
    await recopyReviewEvents(db())

    const copied = await threadRows()
    const untiered = (rows: Row[]) => rows.map(({ tier: _tier, ...row }) => row)
    expect(untiered(copied)).toEqual(untiered(written))
    for (const [index, row] of copied.entries()) {
      if (row.tier) expect(row.tier).toBe(written[index]!.tier)
    }
    expect(await statuses()).toEqual(hookStatuses)
    expect(await statuses()).toEqual(await ruleStatuses())

    const ids = () => query('select id, tier from thread_events order by id')
    const before = await ids()
    await recopyReviewEvents(db())
    expect(await ids()).toEqual(before)
  })

  it('runs the copy in up, and down keeps the copied rows', async () => {
    const { payload } = scratch
    const count = async () =>
      (await query(`select count(*)::int as n from thread_events where kind::text <> 'reviewer'`))[0]!.n
    const total = (await count()) as number
    const lost = await loseThreadRows()
    expect(lost).toBeGreaterThan(0)

    const migrate = async (step: typeof up | typeof down) => {
      const transactionID = (await payload.db.beginTransaction())!
      const session = (payload.db.sessions as PostgresAdapter['sessions'])[transactionID]!.db
      const req = await createLocalReq({}, payload)
      req.transactionID = transactionID
      await step({ db: session as never, req, payload })
      await payload.db.commitTransaction(transactionID)
    }
    await migrate(down)
    expect(await count()).toBe(total - lost)
    await migrate(up)
    expect(await count()).toBe(total)
    expect(await statuses()).toEqual(await ruleStatuses())
    await migrate(down)
    expect(await count()).toBe(total)
    await migrate(up)
    expect(await count()).toBe(total)
  })

  it('refuses a missed review event that is no move', async () => {
    await scratch.payload.db.pool.query(
      `insert into review_events (article_id, "from", "to", "at") values ($1, 'draft', 'draft', now())`,
      [seed.documents[0]!.id],
    )
    await expect(recopyReviewEvents(db())).rejects.toThrow()
  })
})
