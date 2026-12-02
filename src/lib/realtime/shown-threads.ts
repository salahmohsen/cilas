import { documentLinks } from '@/lib/document-href'
import type { ReviewedCollection } from '@/lib/reviewed-fields'

/**
 * The review threads this tab shows now, by the locale-free links of their
 * documents. A notification that links to one shows no toast here: the
 * thread itself shows what happened.
 */
const shown = new Map<string, number>()

/** The tab shows this document's thread; returns the end of it. */
export const showThread = (collection: ReviewedCollection, id: number): (() => void) => {
  const links = documentLinks(collection, id)
  for (const link of links) shown.set(link, (shown.get(link) ?? 0) + 1)
  return () => {
    for (const link of links) {
      const count = (shown.get(link) ?? 1) - 1
      if (count > 0) shown.set(link, count)
      else shown.delete(link)
    }
  }
}

export const isThreadShown = (link: string | null | undefined): boolean =>
  Boolean(link && shown.has(link))
