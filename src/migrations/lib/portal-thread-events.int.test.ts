import { createLocalReq } from 'payload'
import type { PostgresAdapter } from '@payloadcms/db-postgres'
import { sql } from '@payloadcms/db-postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { down, up } from '@/migrations/20261202_034733_portal_thread_events'
import { mockNetwork } from '../../../testing/msw-node.test-utils'
import { resendInbox } from '../../../testing/resend.test-utils'
import { seedReviewMoves } from '../../../testing/review-moves.fixture'
import { scratchPayload } from '../../../testing/scratch-database.test-utils'

mockNetwork(resendInbox().handler)

type Scratch = Awaited<ReturnType<typeof scratchPayload>>
type Thread = Record<string, unknown>

const DOCUMENT_ID = 'coalesce(article_id, course_id, publication_id)'

const threadRows = (db: { execute: PostgresAdapter['drizzle']['execute'] }) =>
  db
    .execute(
      sql.raw(`select ${DOCUMENT_ID} as document, article_id, publication_id, at, actor_id, side, kind, body,
        status, note, source, version, tier from thread_events order by at, id`),
    )
    .then((result) => result.rows as Thread[])

describe('portal thread events: migration', () => {
  let scratch: Scratch
  let documents: { table: string; column: string; id: number }[]

  beforeAll(async () => {
    scratch = await scratchPayload()
    documents = (await seedReviewMoves(scratch.payload)).documents
  })
  afterAll(async () => {
    await scratch?.destroy()
  })

  const inTransaction = async <T>(work: (args: { db: never; req: never }) => Promise<T>) => {
    const { payload } = scratch
    const transactionID = await payload.db.beginTransaction()
    if (!transactionID) throw new Error('The migration test needs a transaction')
    const db = (payload.db.sessions as PostgresAdapter['sessions'])[transactionID].db
    const req = await createLocalReq({}, payload)
    req.transactionID = transactionID
    try {
      return await work({ db: db as never, req: req as never })
    } finally {
      await payload.db.rollbackTransaction(transactionID)
    }
  }

  it('copies every review event to the thread event the hook writes, and computes thread_status the same', async () => {
    const { pool } = scratch.payload.db
    const written = await pool.query(
      `select coalesce(article_id, course_id, publication_id) as document, article_id, publication_id, at, actor_id,
        side, kind, body, status, note, source, version, tier from thread_events order by at, id`,
    )
    const statusOf = async () => {
      const rows: Record<string, string | null> = {}
      for (const { table, id } of documents) {
        const { rows: found } = await pool.query(`select thread_status from ${table} where id = $1`, [id])
        rows[`${table}:${id}`] = found[0].thread_status
      }
      return rows
    }
    const hookStatus = await statusOf()
    const { rows: reviewRows } = await pool.query('select count(*)::int as n from review_events')
    expect(written.rows.length).toBe(reviewRows[0].n)
    expect(new Set(Object.values(hookStatus))).toEqual(
      new Set(['published', 'declined', 'withdrawn', 'discussion', 'edits', 'removed', 'removal', 'sent']),
    )

    const migrated = await inTransaction(async ({ db, req }) => {
      await down({ db, payload: scratch.payload, req } as never)
      const gone = await (db as never as { execute: (q: unknown) => Promise<{ rows: unknown[] }> }).execute(
        sql`select count(*)::int as n from information_schema.tables where table_name in ('thread_events', 'thread_reads')`,
      )
      expect((gone.rows[0] as { n: number }).n).toBe(0)
      await up({ db, payload: scratch.payload, req } as never)
      const rows = await threadRows(db as never)
      const statuses: Record<string, string | null> = {}
      for (const { table, id } of documents) {
        const result = await (db as never as { execute: (q: unknown) => Promise<{ rows: Thread[] }> }).execute(
          sql.raw(`select thread_status from ${table} where id = ${id}`),
        )
        statuses[`${table}:${id}`] = result.rows[0]!.thread_status as string | null
      }
      return { rows, statuses }
    })

    const strip = (rows: Thread[]) =>
      rows.map(({ tier: _tier, ...row }) => ({ ...row, at: new Date(row.at as string).toISOString() }))
    expect(strip(migrated.rows)).toEqual(strip(written.rows))
    const tiered = migrated.rows.flatMap((row, index) =>
      row.tier ? [{ row, hook: written.rows[index] as Thread }] : [],
    )
    expect(tiered.length).toBeGreaterThan(0)
    for (const { row, hook } of tiered) expect(row.tier).toBe(hook.tier)
    expect(migrated.statuses).toEqual(hookStatus)
    expect(migrated.rows.some((row) => row.status === 'published' && row.tier === 'community')).toBe(true)
  })

  it('refuses a review event that is no move', async () => {
    const [{ id }] = documents
    await inTransaction(async ({ db, req }) => {
      await down({ db, payload: scratch.payload, req } as never)
      await (db as never as { execute: (q: unknown) => Promise<unknown> }).execute(
        sql.raw(
          `insert into review_events (article_id, "from", "to", "at") values (${id}, 'draft', 'draft', now())`,
        ),
      )
      await expect(up({ db, payload: scratch.payload, req } as never)).rejects.toThrow()
    })
  })

  it('down removes only what up added', async () => {
    await inTransaction(async ({ db, req }) => {
      const query = (statement: string) =>
        (db as never as { execute: (q: unknown) => Promise<{ rows: { n: number }[] }> }).execute(
          sql.raw(statement),
        )
      const before = await query('select count(*)::int as n from review_events')
      await down({ db, payload: scratch.payload, req } as never)
      expect((await query('select count(*)::int as n from review_events')).rows[0]!.n).toBe(
        before.rows[0]!.n,
      )
      expect(
        (await query("select count(*)::int as n from information_schema.columns where column_name like '%thread_status'"))
          .rows[0]!.n,
      ).toBe(0)
    })
  })
})
