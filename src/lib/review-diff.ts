import { diffArrays } from 'diff'

import { routing, type Locale } from '@/i18n/routing'

import { relId, relIds } from './relation'
import type { ReviewState } from './review'
import { OWNER_FIELD } from './reviewed-collections'
import { OPTION_FIELDS, REVIEWED_FIELDS, type ReviewedCollection } from './reviewed-fields'
import { fingerprint, type ReviewedDoc } from './review-status'

/** A run of changed paragraphs. `at` is the place of its first paragraph in the new copy, from 0. */
export type Hunk = { at: number; removed: string[]; added: string[] }

export type FieldChange =
  | {
      field: string
      locale: Locale | null
      kind: 'text'
      before: string | null
      after: string | null
    }
  | {
      field: string
      locale: Locale | null
      kind: 'richText'
      hunks: Hunk[]
    }
  /** A list of names or titles: people, related documents, tags. */
  | { field: string; kind: 'list'; added: string[]; removed: string[] }
  /** A select field: the stored values; the view writes their labels. */
  | { field: string; kind: 'options'; before: string[]; after: string[] }
  /** Only formatting or links differ: the text is the same. */
  | { field: string; locale: Locale | null; kind: 'formatting' }

/**
 * `changes`: the compared fields that differ (empty when nothing does).
 * `pruned`: the base copy is gone. `none`: there is nothing to compare with,
 * a first submission (the caller decides this from `diffBaseId`).
 */
export type ReviewDiff =
  | { kind: 'changes'; changes: FieldChange[] }
  | { kind: 'pruned' }
  | { kind: 'none' }

/** Fields whose value is a rich text tree. */
export const RICH_TEXT: Record<ReviewedCollection, readonly string[]> = {
  articles: ['body'],
  courses: ['description'],
  publications: ['intro'],
}

/** The documents a relation field points at; their titles come from `labels`. */
export type LabelTarget = 'people' | 'articles' | 'media'

/** Fields whose value is a list of documents, shown as names or titles. The owners are one of them. */
export const RELATED: Record<ReviewedCollection, Record<string, LabelTarget>> = {
  articles: {
    [OWNER_FIELD.articles]: 'people',
    related_articles: 'articles',
    cover_image: 'media',
  },
  courses: { [OWNER_FIELD.courses]: 'people', cover_image: 'media' },
  publications: {
    [OWNER_FIELD.publications]: 'people',
    articles: 'articles',
    cover_image: 'media',
  },
}

/** The key of a document in the `labels` map of `reviewDiff`. */
export const labelKey = (target: LabelTarget, id: number) => `${target}:${id}`

/** The tags of an article: rows with one `tag` text each. */
const tagsOf = (value: unknown): string[] =>
  (Array.isArray(value) ? value : []).flatMap((row) =>
    isPlainObject(row) && typeof row.tag === 'string' && row.tag.trim() ? [row.tag.trim()] : [],
  )

/** A list's change: what only the new copy has, and what only the old one had. */
const listChange = (field: string, before: string[], after: string[]): FieldChange | null => {
  const added = after.filter((item) => !before.includes(item))
  const removed = before.filter((item) => !after.includes(item))
  return added.length > 0 || removed.length > 0 ? { field, kind: 'list', added, removed } : null
}

const valuesOf = (value: unknown): string[] =>
  (Array.isArray(value) ? value : [value]).flatMap((item) =>
    typeof item === 'string' && item !== '' ? [item] : [],
  )

/**
 * Which copy a decision is read against (spec D9). A live document is read
 * against its live row. A document that is not live is read against the
 * version the latest `changes_requested` event names; none: a first submission.
 * `events` come oldest first.
 */
export const diffBaseId = (
  events: { to: ReviewState; version: number | null }[],
  live: boolean,
): 'live' | number | null => {
  if (live) return 'live'
  const returned = events.findLast((event) => event.to === 'changes_requested')
  return returned?.version ?? null
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** A value read with `locale: 'all'`: an object whose every key is a site locale. */
const isLocalized = (value: unknown): value is Partial<Record<Locale, unknown>> => {
  if (!isPlainObject(value)) return false
  const keys = Object.keys(value)
  return (
    keys.length > 0 && keys.every((key) => (routing.locales as readonly string[]).includes(key))
  )
}

/** The value of a field per locale; one entry with a `null` locale when the field is not localized. */
export const perLocale = (value: unknown): [Locale | null, unknown][] =>
  isLocalized(value)
    ? routing.locales.flatMap((locale) =>
        locale in value ? [[locale, value[locale]] as const] : [],
      )
    : [[null, value]]

/** Nodes that stack their children on separate lines. */
const STACKS = new Set(['root', 'list', 'table', 'tablerow'])

const textOfNode = (node: unknown): string => {
  if (!isPlainObject(node)) return ''
  if (typeof node.text === 'string') return node.text
  if (node.type === 'linebreak') return '\n'
  const children = Array.isArray(node.children) ? node.children : []
  if (children.length === 0) {
    // A block with no text (an upload, a video, a mention) still counts as a change: its value
    // and its fields say which one it is.
    if (typeof node.type !== 'string' || node.type === 'paragraph') return ''
    const value = relId(node.value as never)
    const fields = node.fields === undefined ? '' : fingerprint(node.fields)
    return `[${[node.type, value == null ? '' : String(value), fields === '' || fields === '{}' ? '' : fields].filter(Boolean).join(' ')}]`
  }
  const stacked =
    STACKS.has(String(node.type)) ||
    children.some((child) => isPlainObject(child) && child.type === 'list')
  return children.map(textOfNode).join(stacked ? '\n' : '')
}

/** The paragraphs of a rich text value as plain text, one per top-level block. Never markup. */
export const blocksOf = (value: unknown): string[] => {
  const root = isPlainObject(value) && isPlainObject(value.root) ? value.root : null
  const children = root && Array.isArray(root.children) ? root.children : []
  return children.map(textOfNode).filter((text) => text !== '')
}

const hunksOf = (before: string[], after: string[]) => {
  const hunks: Hunk[] = []
  let open: Hunk | null = null
  let at = 0
  for (const part of diffArrays(before, after)) {
    if (!part.added && !part.removed) {
      open = null
      at += part.value.length
      continue
    }
    if (!open) hunks.push((open = { at, removed: [], added: [] }))
    if (part.added) {
      open.added.push(...part.value)
      at += part.value.length
    } else open.removed.push(...part.value)
  }
  return hunks
}

const textOf = (value: unknown): string | null => {
  if (value === null || value === undefined || value === '') return null
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return fingerprint(value)
}

/**
 * The reviewed fields that differ between `base` and `submitted`, both read
 * with `locale: 'all'`. A field differs by the same rule `hasUnsentEdits` uses
 * (no Lexical node ids, no empty values). A null `base` is a copy that is
 * gone (`pruned`). `labels` maps a related document (`labelKey`) to the name or title shown.
 */
export const reviewDiff = (
  collection: ReviewedCollection,
  base: ReviewedDoc | null,
  submitted: ReviewedDoc,
  labels: ReadonlyMap<string, string>,
): ReviewDiff => {
  if (!base) return { kind: 'pruned' }
  const changes: FieldChange[] = []
  for (const field of REVIEWED_FIELDS[collection]) {
    if (fingerprint(base[field]) === fingerprint(submitted[field])) continue
    const target = RELATED[collection][field]
    if (target) {
      const nameOf = (id: number) => labels.get(labelKey(target, id)) ?? `#${id}`
      const change = listChange(
        field,
        relIds(base[field]).map(nameOf),
        relIds(submitted[field]).map(nameOf),
      )
      if (change) changes.push(change)
      continue
    }
    if (field === 'tags') {
      const change = listChange(field, tagsOf(base[field]), tagsOf(submitted[field]))
      if (change) changes.push(change)
      continue
    }
    if (OPTION_FIELDS.has(field)) {
      changes.push({
        field,
        kind: 'options',
        before: valuesOf(base[field]),
        after: valuesOf(submitted[field]),
      })
      continue
    }
    const locales = new Map(perLocale(base[field]))
    for (const [locale, after] of perLocale(submitted[field])) {
      const before = locales.get(locale)
      locales.delete(locale)
      pushChange(changes, collection, field, locale, before, after)
    }
    for (const [locale, before] of locales)
      pushChange(changes, collection, field, locale, before, undefined)
  }
  return { kind: 'changes', changes }
}

const pushChange = (
  changes: FieldChange[],
  collection: ReviewedCollection,
  field: string,
  locale: Locale | null,
  before: unknown,
  after: unknown,
) => {
  if (fingerprint(before) === fingerprint(after)) return
  if (RICH_TEXT[collection].includes(field)) {
    const hunks = hunksOf(blocksOf(before), blocksOf(after))
    // The text is the same but the copies differ: a bold word, a link address.
    if (hunks.length > 0) changes.push({ field, locale, kind: 'richText', hunks })
    else changes.push({ field, locale, kind: 'formatting' })
    return
  }
  const [was, now] = [textOf(before), textOf(after)]
  if (was !== now) changes.push({ field, locale, kind: 'text', before: was, after: now })
}
