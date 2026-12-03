import { sql, type PostgresAdapter } from '@payloadcms/db-postgres'
import type { PayloadRequest } from 'payload'

import { NOTIFICATION_CHANNEL, TAB_HEADER } from './events'

/** Postgres refuses a NOTIFY payload of 8000 bytes or more. */
export const MAX_PAYLOAD = 7800

/** Whether a NOTIFY payload fits, counted in bytes. */
export const fits = (payload: string) => Buffer.byteLength(payload) <= MAX_PAYLOAD

/**
 * The tab that made the request. A REST call carries the header on `req`; a
 * Local API call (src/lib/notify.ts) gets a fresh `req`, so this reads the
 * incoming request through Next. Outside a request (a job) there is none.
 */
export const originOf = async (req: PayloadRequest): Promise<string | undefined> => {
  const own = req.headers?.get(TAB_HEADER)
  if (own) return own
  try {
    const { headers } = await import('next/headers')
    return (await headers()).get(TAB_HEADER) ?? undefined
  } catch {
    return undefined
  }
}

/**
 * Sends `payload` with `pg_notify` in the request's transaction: Postgres
 * delivers it to every listening instance on commit, and never on rollback.
 * A failed send is logged, never thrown: the tabs refetch on reconnect.
 */
export const sendInTransaction = async (req: PayloadRequest, payload: string, what: string) => {
  const adapter = req.payload.db as unknown as PostgresAdapter
  const db =
    (req.transactionID && adapter.sessions?.[await req.transactionID]?.db) || adapter.drizzle
  try {
    await db.execute(sql`select pg_notify(${NOTIFICATION_CHANNEL}, ${payload})`)
  } catch (error) {
    req.payload.logger.error({ err: error, msg: `${what} not sent` })
  }
}
