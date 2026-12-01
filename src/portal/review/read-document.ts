import type { Payload, PayloadRequest } from 'payload'

import { getCourseSessions } from '@/api/sessions.api'
import { otherLocale, type Locale } from '@/i18n/routing'
import { readableLatestVersion } from '@/lib/latest-version'
import { reviewRowsIn, type ReviewHistoryRow } from '@/lib/review-history'
import { inSnapshot } from '@/lib/read-snapshot'
import type { ReviewedCollection } from '@/lib/reviewed-fields'
import { statusInputOf, statusOf, type ReviewedDoc, type StatusKey } from '@/lib/review-status'
import type { Article, Course, Publication, Session, User } from '@/payload-types'

type DocOf = { articles: Article; courses: Course; publications: Publication }

export type ReviewedRead<C extends ReviewedCollection = ReviewedCollection> = {
  main: DocOf[C]
  /** The latest copy, as `statusInputOf` expects it: its `version` object with `id` set to the parent id. */
  latest: DocOf[C]
  latestVersionId: number
  key: StatusKey
  /** When the latest copy was last saved: what a decision names as the copy it saw. */
  updatedAt: string
  /** The course's sessions; none for another collection. */
  sessions: Session[]
  /** The review moves, oldest first, from the same snapshot as `key`. */
  history: ReviewHistoryRow[]
  /** The main row and the latest copy with every locale, no relations populated: what a diff compares. */
  everyLocale: { main: ReviewedDoc; latest: ReviewedDoc }
}

/**
 * A reviewed document for a reader who may see its latest copy (a current
 * owner or an admin), else null. Every read runs in one snapshot, so the
 * access check, the rows and the status key describe one state.
 *
 * `main` and `latest` are read in `locale` for display. The key compares every
 * locale, so an edit made in the other language still reads as unsent.
 */
export const readDocument = async <C extends ReviewedCollection>(
  payload: Payload,
  user: User,
  target: { collection: C; id: number },
  locale: Locale,
): Promise<ReviewedRead<C> | null> =>
  inSnapshot(payload, (req) => readDocumentIn(payload, req, user, target, locale))

/**
 * `readDocument` inside the caller's snapshot (`inSnapshot`), so a caller that
 * reads more rows after it (the To review pane) sees the same state. A null
 * result is final: return at once, as `inSnapshot` explains.
 */
export const readDocumentIn = async <C extends ReviewedCollection>(
  payload: Payload,
  req: PayloadRequest,
  user: User,
  target: { collection: C; id: number },
  locale: Locale,
): Promise<ReviewedRead<C> | null> => {
  const { id } = target
  const collection: ReviewedCollection = target.collection
  const shown = { req, depth: 2, locale, fallbackLocale: otherLocale(locale) } as const
  const version = await readableLatestVersion(payload, collection, id, user, shown)
  if (!version) return null
  // WARNING: the latest copy decided access above; main-row authors can lag it, so read main ungated.
  const mainRead = { req, overrideAccess: true } as const
  const main = await payload.findByID({
    collection,
    id,
    draft: false,
    joins: false as never,
    disableErrors: true,
    ...shown,
    ...mainRead,
  })
  if (!main) return null

  const everyLocale = { ...mainRead, depth: 0, locale: 'all' } as const
  const mainAll = await payload.findByID({
    collection,
    id,
    draft: false,
    joins: false as never,
    disableErrors: true,
    ...everyLocale,
  })
  const versionAll = await readableLatestVersion(payload, collection, id, user, {
    req,
    depth: 0,
    locale: 'all',
  })
  if (!mainAll || !versionAll) return null

  const parent = (row: { version: object }) => ({ ...row.version, id }) as unknown as ReviewedDoc
  const key = statusOf(
    statusInputOf({
      collection,
      main: mainAll as unknown as ReviewedDoc,
      latest: parent(versionAll),
      read: 'full',
    }),
  )
  // The document gate above already admitted this reader (a fellow of the latest copy
  // included), so read the sessions as the gated caller, not through the main course's fellows.
  const sessions =
    collection === 'courses'
      ? ((await getCourseSessions(payload, [id], { locale, reader: 'all', req })).get(id) ?? [])
      : []
  const history = await reviewRowsIn(payload, req, collection, id, locale)
  return {
    main: main as unknown as DocOf[C],
    latest: parent(version) as unknown as DocOf[C],
    latestVersionId: Number(version.id),
    key,
    updatedAt: version.updatedAt,
    sessions,
    history,
    everyLocale: {
      main: mainAll as unknown as ReviewedDoc,
      latest: parent(versionAll),
    },
  }
}
