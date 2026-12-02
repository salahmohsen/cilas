import { createLocalReq } from 'payload'
import type { PostgresAdapter } from '@payloadcms/db-postgres'
import { sql } from '@payloadcms/db-postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { down, up } from '@/migrations/20261202_034733_portal_thread_events'
import { mockNetwork } from '../../../testing/msw-node.test-utils'
import { resendInbox } from '../../../testing/resend.test-utils'
import { scratchPayload } from '../../../testing/scratch-database.test-utils'

mockNetwork(resendInbox().handler)

type Scratch = Awaited<ReturnType<typeof scratchPayload>>
type Thread = Record<string, unknown>

const seedMoves = async (scratch: Scratch) => {
  const { payload } = scratch
  const { createTracker, uniq } = await import('../../../testing/payload.fixture')
  const { account } = await import('../../../testing/portal.fixture')
  const { trustedWrites, writePublishedArticle } = await import(
    '../../../testing/portal-lists.fixture'
  )
  const { track } = createTracker()
  const login = async (key: 'admin' | 'student', name: string) => {
    const made = await account(payload, track, key, name)
    const { user } = await payload.login({
      collection: 'users',
      data: { email: made.email, password: made.password },
      depth: 0,
    })
    return user!
  }
  const admin = await login('admin', 'migration-admin')
  const owner = await login('student', 'migration-owner')
  const writes = trustedWrites(payload, track)
  const person = Number(owner.person)

  const as = (user: typeof admin) => ({ user, overrideAccess: false, depth: 0 }) as const
  const to = (
    collection: 'articles' | 'publications',
    id: number,
    user: typeof admin,
    status: string,
    extra: Record<string, unknown> = {},
    review_note?: string,
  ) =>
    payload.update({
      collection,
      id,
      data: { review: { status, review_note, ...extra } } as never,
      ...as(user),
    })

  const draft = (label: string, tier = 'owner') =>
    writes.create('articles', {
      title: uniq(label),
      slug: uniq(label),
      authors: [person],
      tier,
      review: { status: 'draft' },
    })
  const published = (label: string) =>
    writePublishedArticle(writes.create, person, uniq(label))

  const flow = await draft('migration-flow')
  await to('articles', flow, owner, 'submitted')
  await to('articles', flow, admin, 'changes_requested', {}, '  Shorten it.  ')
  await to('articles', flow, owner, 'submitted')
  await to('articles', flow, admin, 'changes_requested', {}, ' ')
  await to('articles', flow, owner, 'submitted')
  await to('articles', flow, admin, 'approved')
  const declined = await draft('migration-declined')
  await to('articles', declined, owner, 'submitted')
  await to('articles', declined, admin, 'rejected', {}, 'Not a fit.')
  const withdrawn = await draft('migration-withdrawn')
  await to('articles', withdrawn, owner, 'submitted')
  await to('articles', withdrawn, owner, 'draft')
  const live = await published('migration-live')
  await writes.edit('articles', live, { title: uniq('migration-live-edit') })
  await to('articles', live, owner, 'submitted', { request: 'changes' })
  await to('articles', live, admin, 'changes_requested', {}, 'More detail.')
  await to('articles', live, owner, 'draft')
  await to('articles', live, owner, 'submitted', { request: 'changes' })
  await to('articles', live, admin, 'rejected', {}, 'No.')
  const kept = await published('migration-kept')
  await to('articles', kept, owner, 'submitted', { request: 'removal' })
  await to('articles', kept, admin, 'rejected', {}, 'It stays.')
  const taken = await published('migration-removal-withdrawn')
  await to('articles', taken, owner, 'submitted', { request: 'removal' })
  await to('articles', taken, owner, 'draft')
  const removed = await published('migration-removed')
  await to('articles', removed, owner, 'submitted', { request: 'removal' })
  await to('articles', removed, admin, 'draft', {}, 'Taken down as asked.')
  const unpublished = await published('migration-unpublished')
  await payload.update({
    collection: 'articles',
    id: unpublished,
    data: { _status: 'draft', review: { status: 'draft' } } as never,
    overrideAccess: true,
  })
  const sent = await draft('migration-sent')
  await to('articles', sent, owner, 'submitted')
  const talking = await draft('migration-talking')
  await to('articles', talking, owner, 'submitted')
  await to('articles', talking, admin, 'changes_requested', {}, 'A question.')
  const editing = await published('migration-edits')
  await to('articles', editing, owner, 'submitted', { request: 'changes' })
  const asking = await published('migration-removal-asked')
  await to('articles', asking, owner, 'submitted', { request: 'removal' })
  const returned = await draft('migration-returned')
  await to('articles', returned, owner, 'submitted')
  await to('articles', returned, admin, 'draft')
  const tiered = await draft('migration-tiered', 'community')
  await to('articles', tiered, owner, 'submitted')
  await to('articles', tiered, admin, 'approved')
  const publication = (
    await payload.create({
      collection: 'publications',
      data: {
        title: uniq('Migration publication'),
        slug: uniq('migration-publication'),
        kind: 'research',
        editors: [person],
        review: { status: 'submitted' },
      } as never,
      overrideAccess: true,
    })
  ).id
  await payload.update({
    collection: 'publications',
    id: publication,
    data: { _status: 'published', review: { status: 'approved' } } as never,
    overrideAccess: true,
  })
  return [
    ...[flow, declined, withdrawn, live, kept, taken, removed, unpublished, sent, talking, editing, asking, returned, tiered].map((id) => ({
      table: 'articles',
      column: 'article_id',
      id,
    })),
    { table: 'publications', column: 'publication_id', id: publication },
  ]
}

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
    documents = await seedMoves(scratch)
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
        sql`select count(*)::int as n from information_schema.tables where table_name like 'thread_%'`,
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
