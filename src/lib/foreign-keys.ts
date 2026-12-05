import type { PostgresAdapterArgs } from '@payloadcms/db-postgres'
import type { AfterErrorHook } from 'payload'

type SchemaHook = NonNullable<PostgresAdapterArgs['beforeSchemaInit']>[number]
type RawTable = Parameters<SchemaHook>[0]['adapter']['rawTables'][string]

/**
 * Payload gives every relationship `ON DELETE set null`, which a required one
 * (a NOT NULL column) can never carry out. Those become `restrict`, except the
 * columns here, whose row goes with its parent. A column listed here cascades
 * even when it may be null (one of several parent columns, of which a CHECK
 * allows exactly one, so `set null` would fail). List a column only when the
 * parent owns the row and deleting it needs no collection hook: the database
 * runs none, so a row with storage objects, search entries or other cleanup
 * stays `restrict` and the app deletes it first.
 */
const CASCADE = new Set([
  'applicant_comment_reactions.account_id',
  'applicant_comment_reactions.comment_id',
  'applicant_comments.application_id',
  'notifications.recipient_id',
  'payload_mcp_api_keys.user_id',
  'push_subscriptions.user_id',
  'space_preferences.account_id',
  'space_reactions.account_id',
  'space_rsvps.account_id',
  'space_visits.account_id',
  'space_votes.account_id',
  'space_reactions.space_id',
  'space_rsvps.post_id',
  'space_rsvps.space_id',
  'space_visits.space_id',
  'space_votes.post_id',
  'space_votes.space_id',
  'form_submissions_result_enrollment_outcomes.enrollment_id',
  'review_events.article_id',
  'review_events.course_id',
  'review_events.publication_id',
  'thread_events.article_id',
  'thread_events.course_id',
  'thread_events.publication_id',
  'thread_reads.article_id',
  'thread_reads.course_id',
  'thread_reads.publication_id',
  'thread_reads.user_id',
  'thread_reviewers.article_id',
  'thread_reviewers.course_id',
  'thread_reviewers.publication_id',
  'thread_reviewers.user_id',
])

/** A raw table holds a foreign key on its column, or (in array tables) in its own list. */
const keysOf = (table: RawTable) => [
  ...Object.values(table.columns).flatMap((column) =>
    column.reference ? [{ column, key: column.reference }] : [],
  ),
  ...Object.values(table.foreignKeys ?? {}).map((key) => ({
    column: table.columns[key.columns[0]!]!,
    key,
  })),
]

export const requiredForeignKeys: SchemaHook = ({ adapter, schema }) => {
  const unused = new Set(CASCADE)
  for (const table of Object.values(adapter.rawTables))
    for (const { column, key } of keysOf(table)) {
      if (key.onDelete !== 'set null') continue
      if (unused.delete(`${table.name}.${column.name}`)) key.onDelete = 'cascade'
      else if (column.notNull) key.onDelete = 'restrict'
    }
  if (unused.size) throw new Error(`No required foreign key for: ${[...unused].sort().join(', ')}`)
  return schema
}

type DatabaseError = { code?: string; table?: string; cause?: DatabaseError }

/** `foreign_key_violation`, and the `restrict_violation` that Postgres 18 raises instead. */
const REFUSED = new Set(['23503', '23001'])

/** Says why the database refused a delete, in place of "Something went wrong". */
export const explainRefusedDelete: AfterErrorHook = ({ error, req }) => {
  const cause = (error as DatabaseError).cause
  if (req.method !== 'DELETE' || !cause?.code || !REFUSED.has(cause.code)) return
  const users = cause.table?.replace(/^_|_v$/g, '').replaceAll('_', ' ') ?? 'other records'
  const message = `Other records still use this (${users}). Delete or change them first.`
  return { status: 409, response: { errors: [{ message }] } }
}
