import { relIds } from './relation'
import {
  blocksOf,
  labelKey,
  perLocale,
  reviewDiff,
  RICH_TEXT,
  type FieldChange,
  type LabelTarget,
} from './review-diff'
import { fingerprint, type ReviewedDoc } from './review-status'
import type { ReviewedCollection } from './reviewed-fields'
import type { ChangePart, ContentLang, CoverRef, DetailField, SessionChange } from './thread-parts'
import type { PublishedTier } from './thread-state'
import { wordMarks } from './word-marks'

/** What the parts need from other rows: the names of related documents, and the pictures of covers. */
export type PartLookup = {
  /** The name or title of a related document, by `labelKey`. */
  names: ReadonlyMap<string, string>
  /** A cover's picture, by media id. */
  covers: ReadonlyMap<number, CoverRef>
}

/**
 * Which part each reviewed field makes. This is the one table of the mapping:
 * a field that is not here changes without a part (the review diff still shows
 * it in To review).
 */
const PART_OF_FIELD: Record<
  string,
  | { part: 'title' | 'text' | 'cover' | 'order' | 'reading' }
  | { part: 'people'; role: Extract<ChangePart, { op: 'people' }>['role'] }
  | { part: 'details'; field: DetailField }
> = {
  title: { part: 'title' },
  body: { part: 'text' },
  description: { part: 'text' },
  intro: { part: 'text' },
  cover_image: { part: 'cover' },
  authors: { part: 'people', role: 'authors' },
  fellows: { part: 'people', role: 'fellows' },
  editors: { part: 'people', role: 'editors' },
  articles: { part: 'order' },
  bibliography: { part: 'reading' },
  subtitle: { part: 'details', field: 'subtitle' },
  license: { part: 'details', field: 'licence' },
  requested_tier: { part: 'details', field: 'requestedTier' },
}

const ARABIC = /\p{Script=Arabic}/u
const LATIN = /\p{Script=Latin}/u

/** The language of a text: the locale it is stored in, else the script it is written in. */
const langOf = (locale: string | null, text: string): ContentLang => {
  if (locale === 'en' || locale === 'ar') return locale
  const [arabic, latin] = [ARABIC.test(text), LATIN.test(text)]
  return arabic && latin ? 'mixed' : arabic ? 'ar' : 'en'
}

const EXCERPT_LENGTH = 200

/** A first send has nothing to compare with: its words, its language and its first lines. */
const submissionOf = (collection: ReviewedCollection, current: ReviewedDoc): ChangePart => {
  const field = RICH_TEXT[collection][0]!
  const found = perLocale(current[field]).flatMap(([locale, value]) => {
    const blocks = blocksOf(value)
    return blocks.length > 0 ? [{ locale, blocks }] : []
  })[0]
  const tier: PublishedTier | null =
    current.requested_tier === 'public' || current.requested_tier === 'community'
      ? current.requested_tier
      : null
  const requestedTier = tier ? { requestedTier: tier } : {}
  if (!found) return { op: 'submission', ...requestedTier }
  const text = found.blocks.join('\n')
  return {
    op: 'submission',
    excerpt: text.length > EXCERPT_LENGTH ? `${text.slice(0, EXCERPT_LENGTH).trimEnd()}…` : text,
    lang: langOf(found.locale, text),
    words: text.split(/\s+/).filter(Boolean).length,
    ...requestedTier,
  }
}

const textParts = (change: Extract<FieldChange, { kind: 'richText' }>): ChangePart[] =>
  change.hunks.flatMap((hunk) => {
    const parts: ChangePart[] = []
    const count = Math.max(hunk.removed.length, hunk.added.length)
    for (let at = 0; at < count; at++) {
      const [before, after] = [hunk.removed[at], hunk.added[at]]
      const lang = langOf(change.locale, after ?? before ?? '')
      const field = change.field as 'body' | 'description' | 'intro'
      if (before !== undefined && after !== undefined) {
        parts.push({
          op: 'text',
          field,
          paragraph: hunk.at + at + 1,
          lang,
          segments: wordMarks(before, after, lang),
        })
      } else if (after !== undefined) {
        parts.push({
          op: 'text',
          field,
          paragraph: hunk.at + at + 1,
          lang,
          added: true,
          segments: [{ op: 'add', text: after }],
        })
      } else if (before !== undefined) {
        // A removed paragraph with no new one: it sat where the run of new paragraphs ends.
        parts.push({
          op: 'text',
          field,
          paragraph: hunk.at + hunk.added.length + 1,
          lang,
          segments: [{ op: 'remove', text: before }],
        })
      }
    }
    return parts
  })

/** What a select or text change says as a row of the details part: values as stored, joined. */
const detailRow = (field: DetailField, change: FieldChange) => {
  const [from, to] =
    change.kind === 'text'
      ? [change.before, change.after]
      : change.kind === 'options'
        ? [change.before.join(', '), change.after.join(', ')]
        : [null, null]
  return { field, ...(from ? { from } : {}), ...(to ? { to } : {}) }
}

const idsOf = (doc: ReviewedDoc | null, field: string) => (doc ? relIds(doc[field]) : [])

/**
 * A named entry of a list: its row id, its name (a string or one per locale),
 * and what else of it the owner can edit.
 */
export type Entry = { id: string; title: unknown; details?: unknown }

/** A text that may be stored per locale (`locale: 'all'`): English, else Arabic, else empty. */
const textOf = (value: unknown): string => {
  if (typeof value === 'string') return value.trim()
  if (value && typeof value === 'object') {
    const { en, ar } = value as Record<string, unknown>
    return textOf(en) || textOf(ar)
  }
  return ''
}

/** A name in one locale. A name that is not per locale reads the same in each. */
const textIn = (value: unknown, locale: 'en' | 'ar'): string =>
  textOf(value && typeof value === 'object' ? (value as Record<string, unknown>)[locale] : value)

/** How a name changed, in the first locale that differs (English first). `null`: in none. */
const renameOf = (before: unknown, after: unknown): { was: string; title: string } | null => {
  const locale = (['en', 'ar'] as const).find((at) => textIn(before, at) !== textIn(after, at))
  return locale
    ? {
        was: textIn(before, locale) || textOf(before),
        title: textIn(after, locale) || textOf(after),
      }
    : null
}

/**
 * A list of named entries before and after, by row id: each entry of `after`
 * kept, renamed, edited, reordered or added, then each one gone. `null`: nothing
 * changed. An entry is reordered when its place among the entries of both lists changed.
 */
export const entryChanges = (
  op: 'sessions' | 'reading',
  before: readonly Entry[],
  after: readonly Entry[],
  untitled: (place: number) => string,
): Extract<ChangePart, { op: 'sessions' | 'reading' }> | null => {
  const was = new Map(before.map((entry, place) => [entry.id, { ...entry, place }]))
  const now = new Set(after.map(({ id }) => id))
  const stayed = before.filter(({ id }) => now.has(id))
  const reordered = new Set(
    after
      .filter(({ id }) => was.has(id))
      .flatMap(({ id }, at) => (stayed[at]?.id === id ? [] : id)),
  )
  const items = after.map((entry, place): SessionChange => {
    const title = textOf(entry.title) || untitled(place)
    const old = was.get(entry.id)
    if (!old) return { change: 'added', title }
    const renamed = renameOf(old.title, entry.title)
    if (!renamed) {
      if (fingerprint(old.details) !== fingerprint(entry.details))
        return { change: 'edited', title }
      return { change: reordered.has(entry.id) ? 'reordered' : 'kept', title }
    }
    return {
      change: 'renamed',
      title: renamed.title || untitled(place),
      was: renamed.was || untitled(old.place),
    }
  })
  for (const [id, { title, place }] of was) {
    if (!now.has(id)) items.push({ change: 'removed', title: textOf(title) || untitled(place) })
  }
  if (items.every(({ change }) => change === 'kept')) return null
  const text = items.map(({ title }) => title).join(' ')
  return {
    op,
    lang: langOf(null, text),
    ...(before.length === 0 ? { allNew: true } : {}),
    items,
  }
}

/** The reading list of a course copy, as entries. */
const readingOf = (doc: ReviewedDoc): Entry[] =>
  (Array.isArray(doc.bibliography) ? doc.bibliography : []).flatMap((row: unknown, place) => {
    if (!row || typeof row !== 'object') return []
    const { id, title, ...details } = row as { id?: unknown; title?: unknown }
    return [{ id: typeof id === 'string' ? id : `#${place}`, title, details }]
  })

/**
 * The parts of one save: what `current` changed against `base`, both read
 * with `locale: 'all'`. A null `base` is a first send, which has the one
 * `submission` part. The diff runs once, when the save happens, and the parts
 * are stored; nothing recomputes them when the thread is read.
 */
export const changePartsOf = (
  collection: ReviewedCollection,
  base: ReviewedDoc | null,
  current: ReviewedDoc,
  lookup: PartLookup,
): ChangePart[] => {
  if (!base) return [submissionOf(collection, current)]
  const diff = reviewDiff(collection, base, current, lookup.names)
  if (diff.kind !== 'changes') return []
  const nameOf = (target: LabelTarget, id: number) =>
    lookup.names.get(labelKey(target, id)) ?? `#${id}`

  const titles: ChangePart[] = []
  const texts: ChangePart[] = []
  const rows: Extract<ChangePart, { op: 'details' }>['rows'] = []
  for (const change of diff.changes) {
    const entry = PART_OF_FIELD[change.field]
    if (!entry) continue
    if (entry.part === 'title' && change.kind === 'text') {
      titles.push({
        op: 'title',
        lang: langOf(change.locale, change.after ?? change.before ?? ''),
        from: change.before ?? '',
        to: change.after ?? '',
      })
    } else if (entry.part === 'text' && change.kind === 'richText') {
      texts.push(...textParts(change))
    } else if (entry.part === 'details') {
      rows.push(detailRow(entry.field, change))
    }
  }

  const people: ChangePart[] = diff.changes.flatMap((change) => {
    const entry = PART_OF_FIELD[change.field]
    if (entry?.part !== 'people' || change.kind !== 'list') return []
    const kept = idsOf(current, change.field)
      .map((id) => nameOf('people', id))
      .filter((name) => !change.added.includes(name))
    return [{ op: 'people', role: entry.role, added: change.added, removed: change.removed, kept }]
  })

  // A cover, a reading order and a reading list can change with no name added or removed, so they read the rows.
  const others: ChangePart[] = []
  for (const [field, entry] of Object.entries(PART_OF_FIELD)) {
    if (fingerprint(base[field]) === fingerprint(current[field])) continue
    if (entry.part === 'cover') {
      const [from, to] = [idsOf(base, field)[0], idsOf(current, field)[0]]
      others.push({
        op: 'cover',
        from: from === undefined ? null : (lookup.covers.get(from) ?? null),
        to: to === undefined ? null : (lookup.covers.get(to) ?? null),
      })
    } else if (entry.part === 'reading') {
      const part = entryChanges(
        'reading',
        readingOf(base),
        readingOf(current),
        (place) => `#${place + 1}`,
      )
      if (part) others.push(part)
    } else if (entry.part === 'order') {
      const [before, after] = [idsOf(base, field), idsOf(current, field)]
      if (before.join() === after.join()) continue
      others.push({
        op: 'order',
        ...(before.length === 0 ? { allNew: true } : {}),
        items: after.map((id, place) => ({
          title: nameOf('articles', id),
          from: before.includes(id) ? before.indexOf(id) + 1 : null,
          to: place + 1,
        })),
      })
    }
  }

  return [
    ...titles,
    ...texts,
    ...(rows.length > 0 ? [{ op: 'details' as const, rows }] : []),
    ...others,
    ...people,
  ]
}
