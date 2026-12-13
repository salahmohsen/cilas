'use server'

import config from '@payload-config'
import { getPayload } from 'payload'
import type { ReactNode } from 'react'
import * as z from 'zod'

import { localeOf } from '@/i18n/routing'
import { currentReader } from '@/lib/reader'
import { readOwnedDocument } from '@/portal/document/read-owned'

import { ListPanelBody } from './list-panel-body'
import { listKindOf } from './rows'

const input = z.object({
  collection: z.enum(['articles', 'courses']),
  id: z.number().int().positive(),
  locale: z.string(),
  /** The row's facts, which the page drew from the list the reader already sees. A long fact (many authors) is cut, never refused. */
  facts: z
    .array(z.string().transform((fact) => (fact.length > 300 ? `${fact.slice(0, 299)}…` : fact)))
    .max(12),
  /** How many of the row's applicants wait, from the same list. It only sets a link's words: the page it opens checks access itself. */
  applicants: z.number().int().min(0).max(100_000),
})

export type ListPanelInput = z.infer<typeof input>

/**
 * The side panel's body for one document, read as the signed-in reader, the
 * same way the page reads `?open=`. Null when the reader may not read it.
 * The panel steps through rows with this, so a step loads one document,
 * not the whole list.
 */
export async function listPanelAction(raw: unknown): Promise<ReactNode | null> {
  const parsed = input.safeParse(raw)
  const user = await currentReader()
  if (!parsed.success || !user) return null
  const { collection, id, facts, applicants } = parsed.data
  const kind = listKindOf(user, collection)
  if (!kind) return null
  const locale = localeOf(parsed.data.locale)
  const read = await readOwnedDocument(await getPayload({ config }), user, collection, id, locale)
  if (!read) return null
  return (
    <ListPanelBody
      collection={collection}
      id={id}
      read={read}
      facts={facts}
      applicants={applicants}
      viewer={kind === 'admin' ? 'admin' : 'owner'}
      locale={locale}
    />
  )
}
