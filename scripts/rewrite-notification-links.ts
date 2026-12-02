/**
 * One-off, by hand, after the To review release is deployed: rewrites the
 * `link` of old notifications from the admin editor URLs they were written
 * with to the portal pages that now exist (spec, Document links).
 *
 *   npx tsx scripts/rewrite-notification-links.ts            dry run, writes nothing
 *   npx tsx scripts/rewrite-notification-links.ts --apply    writes
 *
 * The rule is `documentHref`, the one link function: an admin recipient of a
 * document that waits on an admin gets it open in the Inbox, an owner gets the
 * portal page of an article or a course. Run it once on each database. A
 * deploy never runs it, and nothing calls it: not `package.json`, not the
 * Dockerfile, not a migration.
 */
import 'dotenv/config'

import { pathToFileURL } from 'node:url'

import { getPayload, type Payload } from 'payload'

import { isAdminUser } from '@/access'
import { applicantsHref, documentHref } from '@/lib/document-href'
import { latestVersionOf } from '@/lib/latest-version'
import { relId } from '@/lib/relation'
import { statusInputOf, statusOf, waitsOn, type ReviewedDoc } from '@/lib/review-status'
import type { ReviewedCollection } from '@/lib/reviewed-fields'

const PAGE = 200
const SAMPLES = 10

type Skipped = Record<'users' | 'gone' | 'same', number>

export type RewriteResult = {
  scanned: number
  changed: number
  skipped: Skipped
  samples: { id: number; from: string; to: string }[]
}

const REVIEWED_LINK = /^\/admin\/collections\/(articles|courses|publications|users)\/(\d+)$/

const isOldLink = (link: string) =>
  link.startsWith('/admin/collections/') || link.startsWith('/admin/applicants')

/** The key a document is in now, or null when it no longer exists. */
const waitsOnAdmin = async (
  payload: Payload,
  collection: ReviewedCollection,
  id: number,
): Promise<boolean | null> => {
  const main = await payload.findByID({
    collection,
    id,
    draft: false,
    depth: 0,
    locale: 'all',
    joins: false as never,
    disableErrors: true,
    overrideAccess: true,
  })
  if (!main) return null
  const latest = await latestVersionOf(payload, collection, id, {
    locale: 'all',
    overrideAccess: true,
  })
  const key = statusOf(
    statusInputOf({
      collection,
      main: main as unknown as ReviewedDoc,
      latest: latest ? ({ ...latest.version, id } as unknown as ReviewedDoc) : null,
      read: 'full',
    }),
  )
  return waitsOn(key) === 'admin'
}

/**
 * Rewrites the old admin links of notifications. Without `apply` it only
 * counts and samples. A link it does not know (another collection, a list
 * page, an unknown shape) stays and counts as `same`.
 */
export const rewriteNotificationLinks = async (
  payload: Payload,
  {
    apply,
    ids,
  }: {
    apply: boolean
    /** Only these notifications. The command line never sets it; a test does, so it leaves other rows alone. */
    ids?: readonly number[]
  },
): Promise<RewriteResult> => {
  const result: RewriteResult = {
    scanned: 0,
    changed: 0,
    skipped: { users: 0, gone: 0, same: 0 },
    samples: [],
  }
  const waiting = new Map<string, Promise<boolean | null>>()
  const admins = new Map<number, Promise<boolean>>()
  const isAdminRecipient = (id: number) => {
    let known = admins.get(id)
    if (!known) {
      known = payload
        .findByID({
          collection: 'users',
          id,
          depth: 0,
          select: { roles: true },
          disableErrors: true,
          overrideAccess: true,
        })
        .then((user) => Boolean(user) && isAdminUser(user))
      admins.set(id, known)
    }
    return known
  }

  let after = 0
  for (;;) {
    const { docs } = await payload.find({
      collection: 'notifications',
      where: {
        and: [
          { link: { like: '/admin/' } },
          { id: { greater_than: after } },
          ...(ids ? [{ id: { in: [...ids] } }] : []),
        ],
      },
      sort: 'id',
      limit: PAGE,
      pagination: false,
      depth: 0,
      select: { link: true, recipient: true },
      overrideAccess: true,
    })
    if (docs.length === 0) break
    after = docs[docs.length - 1]!.id
    for (const { id, link, recipient } of docs) {
      if (!link || !isOldLink(link)) continue
      result.scanned += 1
      const target = await newLink(link, relId(recipient) as number | null)
      if (target === 'users' || target === 'gone') result.skipped[target] += 1
      else if (target === link) result.skipped.same += 1
      else {
        result.changed += 1
        if (result.samples.length < SAMPLES) result.samples.push({ id, from: link, to: target })
        if (apply) {
          await payload.update({
            collection: 'notifications',
            id,
            data: { link: target },
            overrideAccess: true,
          })
        }
      }
    }
  }
  return result

  async function newLink(link: string, recipient: number | null) {
    if (link.startsWith('/admin/applicants')) {
      const query = new URLSearchParams(link.split('?')[1] ?? '')
      const application = Number(query.get('application'))
      const course = Number(query.get('course'))
      if (application > 0) return applicantsHref({ application })
      if (course > 0) return applicantsHref({ course })
      return link
    }
    const match = REVIEWED_LINK.exec(link)
    if (!match) return link
    const collection = match[1] as ReviewedCollection | 'users'
    if (collection === 'users') return 'users' as const
    const id = Number(match[2])
    const cacheKey = `${collection}:${id}`
    let known = waiting.get(cacheKey)
    if (!known) waiting.set(cacheKey, (known = waitsOnAdmin(payload, collection, id)))
    const waits = await known
    if (waits === null) return 'gone' as const
    const viewer = recipient !== null && (await isAdminRecipient(recipient)) ? 'admin' : 'owner'
    return documentHref({ collection, id, viewer, waiting: waits })
  }
}

const runsAsScript = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href

if (runsAsScript) {
  const apply = process.argv.includes('--apply')
  const { default: config } = await import('../src/payload.config')
  const payload = await getPayload({ config })
  const { rows } = await payload.db.pool.query<{ name: string }>(
    'select current_database() as name',
  )
  console.log(`Database: ${rows[0]!.name}`)
  console.log(
    apply ? 'Mode: apply (writes)' : 'Mode: dry run (writes nothing; add --apply to write)',
  )
  const { scanned, changed, skipped, samples } = await rewriteNotificationLinks(payload, { apply })
  console.log(
    `Scanned ${scanned}. ${apply ? 'Changed' : 'Would change'} ${changed}. ` +
      `Skipped: ${skipped.users} users, ${skipped.gone} gone, ${skipped.same} same.`,
  )
  for (const { id, from, to } of samples) console.log(`  #${id}: ${from} -> ${to}`)
  await payload.destroy()
  // The pool and the realtime publisher keep the process alive.
  process.exit(0)
}
