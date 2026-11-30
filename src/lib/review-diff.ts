import { diffArrays } from 'diff'

import { routing, type Locale } from '@/i18n/routing'

import { relId } from './relation'
import type { ReviewState } from './review'
import { REVIEWED_FIELDS, type ReviewedCollection } from './reviewed-fields'
import { fingerprint, type ReviewedDoc } from './review-status'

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
      hunks: { removed: string[]; added: string[] }[]
    }
  | { field: string; kind: 'people'; added: string[]; removed: string[] }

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
const RICH_TEXT: Record<ReviewedCollection, readonly string[]> = {
  articles: ['body'],
  courses: ['description'],
  publications: ['intro'],
}

/** Fields whose value is a list of people, shown as names. */
const PEOPLE: Record<ReviewedCollection, readonly string[]> = {
  articles: ['authors'],
  courses: ['fellows'],
  publications: ['editors'],
}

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
const perLocale = (value: unknown): [Locale | null, unknown][] =>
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
    // A block with no text (an upload, a video) still counts as a change.
    const value = relId(node.value as never)
    return typeof node.type === 'string' && node.type !== 'paragraph'
      ? `[${node.type}${value === undefined || value === null ? '' : ` ${value}`}]`
      : ''
  }
  const stacked =
    STACKS.has(String(node.type)) ||
    children.some((child) => isPlainObject(child) && child.type === 'list')
  return children.map(textOfNode).join(stacked ? '\n' : '')
}

/** The paragraphs of a rich text value as plain text, one per top-level block. Never markup. */
const blocksOf = (value: unknown): string[] => {
  const root = isPlainObject(value) && isPlainObject(value.root) ? value.root : null
  const children = root && Array.isArray(root.children) ? root.children : []
  return children.map(textOfNode).filter((text) => text !== '')
}

const hunksOf = (before: string[], after: string[]) => {
  const hunks: { removed: string[]; added: string[] }[] = []
  let open: { removed: string[]; added: string[] } | null = null
  for (const part of diffArrays(before, after)) {
    if (!part.added && !part.removed) {
      open = null
      continue
    }
    if (!open) hunks.push((open = { removed: [], added: [] }))
    ;(part.added ? open.added : open.removed).push(...part.value)
  }
  return hunks
}

const textOf = (value: unknown): string | null => {
  if (value === null || value === undefined || value === '') return null
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return fingerprint(value)
}

const idsOf = (value: unknown): number[] =>
  (Array.isArray(value) ? value : []).flatMap((person) => {
    const id = relId(person as never)
    return typeof id === 'number' ? [id] : []
  })

/**
 * The reviewed fields that differ between `base` and `submitted`, both read
 * with `locale: 'all'`. A field differs by the same rule `hasUnsentEdits` uses
 * (no Lexical node ids, no empty values). A null `base` is a copy that is
 * gone (`pruned`). `names` maps a person id to the name shown.
 */
export const reviewDiff = (
  collection: ReviewedCollection,
  base: ReviewedDoc | null,
  submitted: ReviewedDoc,
  names: Map<number, string>,
): ReviewDiff => {
  if (!base) return { kind: 'pruned' }
  const changes: FieldChange[] = []
  for (const field of REVIEWED_FIELDS[collection]) {
    if (fingerprint(base[field]) === fingerprint(submitted[field])) continue
    if (PEOPLE[collection].includes(field)) {
      const before = idsOf(base[field])
      const after = idsOf(submitted[field])
      const nameOf = (id: number) => names.get(id) ?? `#${id}`
      const added = after.filter((id) => !before.includes(id)).map(nameOf)
      const removed = before.filter((id) => !after.includes(id)).map(nameOf)
      if (added.length > 0 || removed.length > 0)
        changes.push({ field, kind: 'people', added, removed })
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
    if (hunks.length > 0) changes.push({ field, locale, kind: 'richText', hunks })
    return
  }
  const [was, now] = [textOf(before), textOf(after)]
  if (was !== now) changes.push({ field, locale, kind: 'text', before: was, after: now })
}
