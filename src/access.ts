import { relId } from '@/lib/relation'
import type {
  Access,
  BaseFilter,
  FieldAccess,
  FieldAffectingData,
  FieldBase,
  FieldHook,
  JoinField,
  PayloadRequest,
  TabAsField,
  Where,
} from 'payload'
import { appendVersionToQueryKey } from 'payload'
import { OWNER_FIELD, type OwnerField } from '@/lib/reviewed-collections'
import {
  assignedDocuments,
  readsThread,
  roleIn,
  seesInternalNotes,
  threadParticipation,
  whereParticipant,
  whereThreadEventReader,
  type ThreadDocument,
  type ThreadParticipation,
} from '@/lib/document-owners'
import type { ReviewedCollection } from '@/lib/reviewed-fields'
import type { User } from '@/payload-types'

/* ============================================================== primitives */

export type Role = User['roles'][number]

export const ADMIN_ROLES = ['admin', 'super_admin'] as const

/** An account's roles; Mailing lists pick members by them too. */
export const ROLE_OPTIONS = [
  { label: 'Super Admin', value: 'super_admin' },
  { label: 'Admin', value: 'admin' },
  { label: 'Fellow', value: 'fellow' },
  { label: 'Member', value: 'member' },
  { label: 'Non-Degree-Seeking Student', value: 'non_degree_seeking' },
] as const

/**
 * The minimum needed to read roles. `admin.hidden` / `admin.condition` receive
 * Payload's `ClientUser`, typed as `{ [key: string]: any } & BaseUser` — it
 * carries the same fields at runtime but is not assignable to full `User` and
 * has no `roles` property of its own, so the role primitives accept this
 * loose shape and read `roles` defensively.
 */
type RoleHolder = { roles?: readonly Role[] | null } | Record<string, unknown> | null | undefined

const rolesOf = (user: RoleHolder): Role[] => {
  const roles = (user as { roles?: unknown } | null | undefined)?.roles
  return Array.isArray(roles) ? (roles as Role[]) : []
}

/** The one place a role is compared. `users.roles` is a hasMany select. */
export const hasRole = (user: RoleHolder, ...roles: Role[]): boolean =>
  rolesOf(user).some((role) => roles.includes(role))

export const isAdminUser = (user: RoleHolder): boolean => hasRole(user, ...ADMIN_ROLES)

export const isFellowUser = (user: RoleHolder): boolean => hasRole(user, 'fellow')

/**
 * Which admin panel an account gets, from the strongest role it holds. A
 * fellow also holds `member`, so `fellow` is tested before `student`.
 */
export type AdminView = 'admin' | 'fellow' | 'student'

export const adminViewOf = (user: RoleHolder): AdminView | null => {
  if (isAdminUser(user)) return 'admin'
  if (isFellowUser(user)) return 'fellow'
  if (hasRole(user, 'member', 'non_degree_seeking')) return 'student'
  return null
}

/**
 * The person a signed-in account acts as, or null when the account is not
 * linked. `person` arrives as an id, or populated when depth > 0.
 */
export const personOf = (user: unknown): number | null => {
  const person = (user as { person?: unknown } | null | undefined)?.person
  const id = relId(person)
  return typeof id === 'number' ? id : null
}

/* ============================================================== rule names */

/**
 * A factory's rule is named after the factory and its arguments, so the
 * access audit (scripts/access-audit.ts) tells two such rules apart. A
 * function argument prints its own name, a Where its JSON, and an option set
 * to `true` its key alone.
 */
const nameOf = (value: unknown): string => {
  if (typeof value === 'function') return value.name || 'anonymous'
  if (Array.isArray(value)) return value.map(nameOf).join('|')
  if (typeof value === 'object' && value !== null) return JSON.stringify(value)
  return String(value)
}

const optionsOf = (options: Record<string, unknown>): string[] =>
  Object.entries(options)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .filter(([, value]) => value !== undefined && value !== false)
    .map(([key, value]) => (value === true ? key : `${key}=${nameOf(value)}`))

const named = <Rule extends (...args: never[]) => unknown>(
  rule: Rule,
  factory: string,
  args: unknown[],
): Rule =>
  Object.defineProperty(rule, 'name', { value: `${factory}(${args.map(nameOf).join(',')})` })

/* ============================================================= constraints */

/**
 * How a user owns a document. The relationship field differs per collection,
 * so ownership is supplied as a constraint builder rather than hardcoded.
 * `false` means this user cannot own anything here (e.g. an account with no
 * linked person), and callers must treat it as "no ownership path".
 */
export type Ownership = (user: User) => Where | false

export const ownsVia = (field: OwnerField | 'person'): Ownership => {
  const owns: Ownership = (user) => {
    const person = personOf(user)
    return person === null
      ? false
      : { [field]: { [field === 'person' ? 'equals' : 'contains']: person } }
  }
  return named(owns, 'ownsVia', [field])
}
export const ownsViaFellows = ownsVia(OWNER_FIELD.courses)
export const ownsViaAuthors = ownsVia(OWNER_FIELD.articles)
export const ownsViaEditors = ownsVia(OWNER_FIELD.publications)
export const ownsViaPerson = ownsVia('person')

/* =========================================================== access rules */

export const anyone: Access = () => true

/** No one through the API. Server code writes with overrideAccess. */
export const nobody = () => false

export const isAuthenticated: Access = ({ req }) => Boolean(req.user)

/**
 * People shown on the site, plus the reader's own person. Admins read
 * everyone, hidden applicants included.
 */
export const readPeople: Access = ({ req }) => {
  if (isAdminUser(req.user)) return true
  const visible: Where = { visible: { equals: true } }
  const own = personOf(req.user)
  return own === null ? visible : { or: [visible, { id: { equals: own } }] }
}

/**
 * The rows of one account. No user matches none: no row has id 0. Not `null`:
 * a consent record outlives its account and then holds a null one.
 */
export const ownAccountWhere = (user: { id?: number } | null | undefined): Where => ({
  account: { equals: user?.id ?? 0 },
})

/** The rows of the signed-in account. An anonymous reader matches none. */
export const ownAccountRows: Access = ({ req }) => ownAccountWhere(req.user)

/** The rows of the signed-in account. An anonymous caller is refused. */
export const signedInOwnAccountRows: Access = ({ req }) =>
  req.user ? ownAccountWhere(req.user) : false

/** Admins: every row. Others: the rows of their own account. */
export const adminOrOwnAccountRows: Access = ({ req }) =>
  isAdminUser(req.user) || ownAccountWhere(req.user)

/** admin + super_admin. Gates write on the editorial collections. */
export const isAdmin: Access = ({ req }) => isAdminUser(req.user)

export const isFellow: Access = ({ req }) => isFellowUser(req.user)

/**
 * Whether an account may propose a course: admins, and fellows with a linked
 * person, since a course is owned through its fellows and an unlinked account
 * could never open the draft it made.
 */
export const mayTeach = (user: RoleHolder): boolean => {
  const view = adminViewOf(user)
  return view === 'admin' || (view === 'fellow' && personOf(user) !== null)
}

export const canTeach: Access = ({ req }) => mayTeach(req.user)

/**
 * Whether the portal offers an account **Propose a course**. A new course adds
 * its creator to `fellows`, which needs a person, so an admin with none cannot.
 */
export const canProposeCourse = (user: RoleHolder): boolean =>
  mayTeach(user) && personOf(user) !== null

/**
 * Review states in which a document is still with its owner: before it is
 * submitted, or once changes are asked for. Submitted, it waits for the
 * admin, and an owner can no longer delete it (editing stays open).
 */
export const WITH_OWNER: Where = { 'review.status': { in: ['draft', 'changes_requested'] } }

/**
 * When an owner may delete a document: while it is with them, or after a
 * decline, never once submitted. Used with `draft: true`, so only a document
 * that was never published (`neverPublished`), and never a live one.
 */
export const OWNER_DELETE: Where = {
  'review.status': { in: ['draft', 'changes_requested', 'rejected'] },
}

/**
 * When an owner may edit a reviewed document: a draft, or a published one.
 * Edits to a published document only ever save a draft beside it
 * (src/lib/review-hooks.ts), so the site keeps showing what was approved
 * until an admin approves the change. Deleting stays draft-only: published
 * work comes down through a removal request.
 *
 * Payload tests this rule on the latest draft version too, and edits that
 * version when it passes, else the published one, dropping the owner's
 * draft. So no review status is refused here: the review hooks refuse an
 * edit to a decided document never published, or to a pending removal request.
 */
export const OWNER_EDITS: Where = { _status: { in: ['draft', 'published'] } }

/** Admins see every row; owners must satisfy the selected constraints. */
export const isAdminOrOwn = (
  owned: Ownership,
  options: { allow?: Role[]; while?: Where; draft?: boolean; versions?: boolean } = {},
): Access => {
  const { allow, while: constraint, draft = false, versions = false } = options
  const rule: Access = ({ req }) => {
    if (isAdminUser(req.user)) return true
    if (!req.user || (allow && !hasRole(req.user, ...allow))) return false
    const owns = owned(req.user)
    if (!owns) return false
    if (versions) return appendVersionToQueryKey(owns)
    if (draft)
      return { and: [owns, { _status: { equals: 'draft' } }, ...(constraint ? [constraint] : [])] }
    return constraint ? { and: [owns, constraint] } : owns
  }
  return named(rule, 'isAdminOrOwn', [owned, ...optionsOf(options)])
}

/**
 * Whether an account may write articles: community members, fellows, visiting
 * students and admins. A non-admin also needs a linked person, since an
 * article is owned through its authors and an unlinked account could never
 * reach it again.
 */
export const mayAuthor = (user: RoleHolder): boolean => {
  const view = adminViewOf(user)
  return view === 'admin' || (view !== null && personOf(user) !== null)
}

export const canAuthor: Access = ({ req }) => mayAuthor(req.user)

/**
 * Wraps an access rule so only admins may publish. Payload asks the update
 * (or create) rule with `_status: 'published'` to decide whether to show the
 * Publish button, so a non-admin gets "Save draft" only, and the API refuses
 * a publish from them as well.
 */
export const adminPublishes = (access: Access): Access => {
  const rule: Access = (args) => {
    const data = args.data as { _status?: unknown } | undefined
    if (data?._status === 'published' && !isAdminUser(args.req.user)) return false
    return access(args)
  }
  return named(rule, 'adminPublishes', [access])
}

/**
 * Who may propose a publication: students (`member`, `non_degree_seeking`),
 * fellows and admins. A non-admin needs a linked person, as with `canAuthor`.
 * Only an admin publishes it (`adminPublishes`).
 */
export const canProposePublication: Access = ({ req }) => mayAuthor(req.user)

/** Enrollments a user may read: their own, and those in courses they teach. */
export const readEnrollments: Access = ({ req }) => {
  if (isAdminUser(req.user)) return true
  const person = personOf(req.user)
  if (person === null) return false
  const own: Where = { person: { equals: person } }
  return isFellowUser(req.user) ? { or: [own, { 'course.fellows': { contains: person } }] } : own
}

/**
 * Admin list filter: a non-admin lists only the documents they own, not every
 * public one they may read. The site keeps reading through `access.read`.
 */
export const ownList =
  (owned: Ownership): BaseFilter =>
  ({ req }) => {
    if (!req.user || isAdminUser(req.user)) return null
    // No linked person: own nothing. No row has id 0.
    return owned(req.user) || { id: { equals: 0 } }
  }

/** For drafts-enabled collections with no tier: the public reads what is published. */
export const publishedOrAdmin: Access = ({ req }) =>
  isAdminUser(req.user) || { _status: { equals: 'published' } }

/**
 * For drafts-enabled collections with an owner but no tier: the public reads
 * what is published, an owner also their own drafts.
 */
export const publishedOrOwn = (owned: Ownership): Access => {
  const rule: Access = ({ req }) => {
    if (isAdminUser(req.user)) return true
    const published: Where = { _status: { equals: 'published' } }
    const owns = req.user ? owned(req.user) : false
    return owns ? { or: [published, owns] } : published
  }
  return named(rule, 'publishedOrOwn', [owned])
}

/**
 * Read rule for a tiered document, keyed on the `tier` field:
 *   `public`   — world, including anonymous
 *   `community` — any signed-in user
 *   `owner`     — only whoever may edit it, via the ownership constraint
 *
 * `tier` says who may see a document. It is not publication state: that is
 * Payload's injected `_status` (`draft` / `published` / `changed`). The two are
 * deliberately named differently so a query or log line naming one can never be
 * mistaken for the other.
 *
 * `owned` is omitted for collections with no owner relationship.
 *
 * One vocabulary across every tiered collection — `public`, not `published`.
 * These are Postgres enums, so a collection whose enum spells the top tier
 * differently makes every read throw rather than return nothing. Articles
 * carries its own inline read rule but uses the same `public`.
 *
 * Collections with drafts enabled (Courses) additionally carry Payload's
 * injected `_status`. It is a publication gate on top of the tier: a document
 * is only served to the audience its `tier` names once `_status` has reached
 * `published`. Until then only someone who may edit it sees it, which is what
 * lets the admin live preview render the draft being edited.
 *
 * That gate only exists on collections with `versions.drafts`, so it is opt-in
 * — collections without drafts must not be filtered on a `_status` column.
 */
export const readTiers = (
  owned?: Ownership,
  { drafts = false }: { drafts?: boolean } = {},
): Access => {
  const rule: Access = ({ req }): Where | boolean => {
    const published: Where = drafts ? { _status: { equals: 'published' } } : {}

    // Whoever may edit the document must be able to read it back for live preview.
    if (req.user && isAdminUser(req.user)) return true

    if (!req.user) {
      return drafts
        ? { and: [{ tier: { equals: 'public' } }, published] }
        : { tier: { equals: 'public' } }
    }

    const visible: Where[] = [
      drafts
        ? { and: [{ tier: { in: ['community', 'public'] } }, published] }
        : { tier: { in: ['community', 'public'] } },
    ]
    const owns = owned?.(req.user)
    if (owns) visible.push(owns)
    return { or: visible }
  }
  return named(rule, 'readTiers', [...(owned ? [owned] : []), ...optionsOf({ drafts })])
}

/** A tier the site lists. `owner` work shows only in the admin and its preview. */
export type SiteTier = 'public' | 'community'

/** The tiers a site page shows its reader: `community` needs an account. */
export const siteTiers = (reader: unknown): SiteTier[] =>
  reader ? ['public', 'community'] : ['public']

/* =========================================================== field rules */

const DENIED_IN_RESTORE = 'adminOnlyDeniedInRestore'

/**
 * Only admins may set `tier`, on create *and* on update.
 *
 * Because the field is inaccessible to fellows, Payload keeps its
 * `defaultValue` — so a fellow-authored course starts as `owner` and can
 * never be published by them. Publishing stays an admin action.
 *
 * During a version restore a denial is also noted in `req.context`, for
 * `keepStoredValue` below.
 */
export const adminOnlyField: FieldAccess = ({ req }) => {
  const allowed = isAdminUser(req.user)
  const context = req.context as Record<string, unknown> | undefined
  if (!allowed && context?.isRestoringVersion) context[DENIED_IN_RESTORE] = true
  return allowed
}

/**
 * Whether the account named by `person` is in the owner list of a document
 * row. The list arrives as ids, or populated when depth > 0.
 */
const listsPerson = (owners: unknown, person: number): boolean =>
  Array.isArray(owners) && owners.some((entry) => relId(entry) === person)

/**
 * The owner test both field rules share. It reads the owner list on the row
 * Payload passes as `doc`, so it costs no query. A read that selects the field
 * without the owner list sees none of it. `withoutDocument` is the answer for
 * an account with a person when Payload passes no row: it asks that way when it
 * checks a `where` or `sort` path a caller sent. Constraints a collection rule
 * returns (`WITH_OWNER`) are not checked this way. When the request has a body,
 * Payload passes `req.data` as the row, which has no owner list.
 */
const ownerRead =
  (owners: OwnerField, withoutDocument: boolean): FieldAccess =>
  ({ req, doc }) => {
    if (isAdminUser(req.user)) return true
    const person = personOf(req.user)
    if (person === null) return false
    return doc === undefined
      ? // GraphQL sends no query string the collection rule could check, so it never filters.
        withoutDocument && req.payloadAPI !== 'GraphQL'
      : listsPerson((doc as Record<string, unknown>)[owners], person)
  }

/**
 * Admins, and the owners of the document being read, see the field. Everyone
 * else, a signed-out reader included, does not. `owners` is the relationship
 * that lists a document's owners, the same field `ownsVia` builds its Where
 * on. A `where` or `sort` check, which has no row, passes for an account with
 * a linked person: owners filter their lists on `review.status`. That check
 * cannot tell whose documents the filter reaches, so the collection's read
 * rule does (`reviewFiltersForOwners`).
 */
export const adminOrOwnerField = (owners: OwnerField): FieldAccess =>
  named(ownerRead(owners, true), 'adminOrOwnerField', [owners])

/**
 * Whether the request filters, sorts or groups on `review.status` or
 * `review.request`: in its parsed query or in its URL (REST, count and
 * distinct included). The step `adminOrOwnerField` cannot take: a field rule
 * sees no document when Payload checks a path, so it cannot limit a filter to
 * the caller's own documents.
 */
const namesReviewPath = (req: PayloadRequest): boolean => {
  const asked = `${JSON.stringify(req.query ?? {})} ${req.url ?? ''}`
  return /review(\.|%2E)(status|request)/i.test(asked)
}

/**
 * A read rule that lets a request filter or sort on the review state only over
 * the caller's own documents. Anyone else who names `review.status` or
 * `review.request` reads the same empty result for every value, so the filter
 * is no oracle for the review state of documents they do not own. Admins and
 * requests that name neither path pass through unchanged. An account with no
 * linked person owns nothing and is refused.
 */
export const reviewFiltersForOwners = (rule: Access, owned: Ownership): Access => {
  const guarded: Access = async (args) => {
    const result = await rule(args)
    const { req } = args
    if (result === false || !req.user || isAdminUser(req.user) || !namesReviewPath(req)) {
      return result
    }
    const owns = owned(req.user)
    if (!owns) return false
    return result === true ? owns : { and: [result, owns] }
  }
  return named(guarded, 'reviewFiltersForOwners', [rule, owned])
}

/**
 * Like `adminOrOwnerField`, but only an admin may filter or sort on the field.
 * For text an admin writes to the owner: a `like` or `exists` filter on a row
 * the account can read would show the text without reading it.
 */
export const adminOrOwnerFieldAdminFilters = (owners: OwnerField): FieldAccess =>
  named(ownerRead(owners, false), 'adminOrOwnerFieldAdminFilters', [owners])

/**
 * A denied field keeps its stored value. On an update Payload puts the stored
 * value back itself, but not when a non-admin restores a version: it saves the
 * field empty (a group as `{}`), so a restored draft would lose its
 * `legacy_url` or `tier`. The hook acts only when `adminOnlyField` denied the
 * field in this restore. Payload skips field access with `overrideAccess:
 * true`, so a server-side restore then writes the old value, as it should.
 * The hook runs after the field's own hooks. Otherwise it returns undefined,
 * which changes nothing: Payload runs sibling fields concurrently, and a value
 * returned late would undo a sibling's hook, such as the slug hook setting
 * `generateSlug`.
 */
const keepStoredValue: FieldHook = ({ context, operation, previousValue }) =>
  operation === 'update' && context.isRestoringVersion && context[DENIED_IN_RESTORE]
    ? structuredClone(previousValue)
    : undefined

/** A field that stores data and takes hooks: not a join, and not a tab. */
type HookedField = Exclude<FieldAffectingData, JoinField | TabAsField>

const adminSets = <F extends HookedField>(field: F, rules: FieldBase['access']): F => ({
  ...field,
  access: { ...field.access, ...rules },
  hooks: { ...field.hooks, beforeChange: [...(field.hooks?.beforeChange ?? []), keepStoredValue] },
})

/** A field only an admin sets, on create and on update. */
export const adminWrites = <F extends HookedField>(field: F): F =>
  adminSets(field, { create: adminOnlyField, update: adminOnlyField })

/** A field anyone who creates the document sets, and only an admin changes. */
export const adminUpdates = <F extends HookedField>(field: F): F =>
  adminSets(field, { update: adminOnlyField })

/* ======================================================== through a relation */

const prefixWhere = (where: Where, field: string): Where =>
  Object.fromEntries(
    Object.entries(where).map(([key, value]) =>
      key === 'and' || key === 'or'
        ? [key, (value as Where[]).map((w) => prefixWhere(w, field))]
        : [`${field}.${key}`, value],
    ),
  )

/**
 * The rule of a related document, applied through the relationship: a
 * session follows its course, so a session is read or edited by whoever may
 * read or edit `course`. The constraints the rule returns are moved under
 * `field`. Not for `create`, which Payload asks with no document to query.
 */
export const throughRelation = (field: string, access: Access): Access => {
  const rule: Access = async (args) => {
    const result = await access(args)
    return typeof result === 'boolean' ? result : prefixWhere(result, field)
  }
  return named(rule, 'throughRelation', [field, access])
}

/* ============================================================ review threads */

/**
 * Who may use review threads: admins (`'all'`), else the threads the account
 * takes part in (`threadParticipation`): the documents its person owns now and
 * those it is an assigned reviewer of. `null`: signed out. The one definition
 * behind the thread rules, so a new reader is one change here. "Own" is the
 * latest version's owner list, the copy `readableLatestVersion` reads, so the
 * REST rule and the Inbox source never disagree.
 */
export const threadReach = async (
  req: PayloadRequest,
): Promise<'all' | ThreadParticipation | null> => {
  if (!req.user) return null
  if (isAdminUser(req.user)) return 'all'
  return threadParticipation(req.payload, req, {
    account: req.user.id,
    person: personOf(req.user),
  })
}

/** Reading a review thread (`thread-events`, `thread-reviewers`): see `threadReach`. */
export const adminOrThreadParticipants: Access = async ({ req }) => {
  const reach = await threadReach(req)
  if (reach === 'all') return true
  return reach ? (whereParticipant(reach) ?? false) : false
}

/**
 * Reading `thread-events`: as `adminOrThreadParticipants`, but an owner who
 * does not review the document reads its `public` events only. The rule is
 * a `Where`, so no read path (REST, the Inbox, its badge, the catch-up) can
 * return an internal note to an owner.
 */
export const threadEventReaders: Access = async ({ req }) => {
  const reach = await threadReach(req)
  if (reach === 'all') return true
  return reach ? (whereThreadEventReader(reach) ?? false) : false
}

export type ThreadRole = 'admin' | 'owner' | 'reviewer'

/**
 * The part the account plays in the thread of one document, `null` for none.
 * An admin is an admin first, an owner who is also assigned an owner: the
 * side of their messages. `internal`: it reads and writes the thread's
 * internal notes (`seesInternalNotes`).
 */
export const threadPartOf = async (
  req: PayloadRequest,
  document: Pick<ThreadDocument, 'collection' | 'id'>,
): Promise<{ role: ThreadRole; internal: boolean } | null> => {
  const reach = await threadReach(req)
  if (!reach) return null
  const role = reach === 'all' ? 'admin' : roleIn(reach, document)
  return role ? { role, internal: seesInternalNotes(reach, document) } : null
}

/**
 * Whether the account reads the thread of one document: an admin, an owner,
 * a reviewer, or a reviewer of a closed round (up to its closing event, which
 * the `thread-events` rule keeps). Reading is all it allows.
 */
export const readsThreadOf = async (
  req: PayloadRequest,
  document: Pick<ThreadDocument, 'collection' | 'id'>,
): Promise<boolean> => {
  const reach = await threadReach(req)
  return reach === 'all' || (reach !== null && readsThread(reach, document))
}

/** The part the account plays in the thread of one document: `threadPartOf`'s role. */
export const threadRoleOf = async (
  req: PayloadRequest,
  document: Pick<ThreadDocument, 'collection' | 'id'>,
): Promise<ThreadRole | null> => (await threadPartOf(req, document))?.role ?? null

/**
 * A reviewed collection's read rule, plus the documents the account is an
 * active reviewer of (`thread-reviewers`): that document and, with
 * `versions`, its versions, drafts included. Read only: no write rule names
 * it. Only an active row counts: from the request after the thread closes, or
 * after an unassign, it reads nothing more of the document.
 */
export const orAssignedReviewer = (
  collection: ReviewedCollection,
  rule: Access,
  options: { versions?: boolean } = {},
): Access => {
  const wrapped: Access = async (args) => {
    const result = await rule(args)
    const { req } = args
    if (result === true || !req.user || isAdminUser(req.user)) return result
    const ids = (await assignedDocuments(req.payload, req, req.user.id))[collection]
    if (ids.length === 0) return result
    const assigned: Where = { [options.versions ? 'parent' : 'id']: { in: ids } }
    return result === false ? assigned : { or: [result, assigned] }
  }
  return named(wrapped, 'orAssignedReviewer', [collection, rule, ...optionsOf(options)])
}
