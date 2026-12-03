/**
 * What one save changed, as a thread's `change` event stores it. The save hook
 * writes these (`src/lib/change-parts.ts`) and the Inbox shows them
 * (`src/portal/one-inbox`). Pure types, so both sides import them from here.
 */
import type { OwnerField } from './reviewed-collections'
import type { PublishedTier } from './thread-state'

/** A run of text in a changed paragraph. */
/** The language of a piece of content, which may differ from the language of the page. */
export type ContentLang = 'en' | 'ar' | 'mixed'

export type Segment = { op: 'keep' | 'add' | 'remove'; text: string }

export type CoverRef = { src: string; alt: string }

export type DetailField =
  | 'subtitle'
  | 'credit'
  | 'coverCredit'
  | 'translator'
  | 'licence'
  | 'requestedTier'

/** One entry of a list with names: a course's sessions, or its reading list. */
export type SessionChange = {
  /** `edited`: same name, something else of the entry changed. `reordered`: only its order did. */
  change: 'kept' | 'added' | 'removed' | 'renamed' | 'edited' | 'reordered'
  title: string
  was?: string
}

/** What one save changed: one variant per operation. */
export type ChangePart =
  | {
      op: 'submission'
      excerpt?: string
      lang?: ContentLang
      words?: number
      requestedTier?: PublishedTier
    }
  | {
      op: 'text'
      field: 'body' | 'description' | 'intro'
      /** The paragraph's place, from 1. `of` is the number of paragraphs, when known. */
      paragraph: number
      of?: number
      lang: ContentLang
      /** A new paragraph: all of it is added. */
      added?: boolean
      segments: Segment[]
    }
  | { op: 'title'; lang: ContentLang; from: string; to: string }
  /** Values in words, already written for the reader. */
  | { op: 'details'; rows: { field: DetailField; from?: string; to?: string }[] }
  | { op: 'cover'; from: CoverRef | null; to: CoverRef | null }
  /** `allNew`: a first list of sessions, so no entry is marked as a change. */
  | { op: 'sessions'; lang?: ContentLang; allNew?: boolean; items: SessionChange[] }
  /** A course's reading list (`bibliography`), by entry. `allNew`: a first list. */
  | { op: 'reading'; lang?: ContentLang; allNew?: boolean; items: SessionChange[] }
  | {
      op: 'people'
      role: OwnerField
      added: string[]
      removed: string[]
      kept: string[]
    }
  /** The new order. `from` is the old place, or null for an article that is new in the list. */
  | { op: 'order'; allNew?: boolean; items: { title: string; from: number | null; to: number }[] }
  | { op: 'removal'; reason: string }

export type ChangeOp = ChangePart['op']
