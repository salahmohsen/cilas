/**
 * What an admin typed into a decision, kept per pending key. A pane forgets its
 * form when the route changes, and Undo must bring the note and the selects
 * back as they were. An entry stays until its item leaves (`clearDraft`).
 * A server refusal that names a field waits here too, for the pane to show it.
 */
export type Draft = {
  note: string
  tier: 'community' | 'public'
  cycle: string
}

const drafts = new Map<string, Draft>()
const refusals = new Map<string, string>()
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((listener) => listener())

export const draftOf = (key: string): Draft | null => drafts.get(key) ?? null

export const saveDraft = (key: string, draft: Draft): void => {
  drafts.set(key, draft)
}

export const clearDraft = (key: string): void => {
  drafts.delete(key)
}

/** The field a 400 named for this item, or null. */
export const refusalOf = (key: string): string | null => refusals.get(key) ?? null

export const setRefusal = (key: string, field: string | null): void => {
  if (field === null) refusals.delete(key)
  else refusals.set(key, field)
  notify()
}

export const subscribeRefusals = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

let wanted: string | null = null

const linkOf = (key: string) =>
  document.querySelector<HTMLElement>(`[data-review-link="${CSS.escape(key)}"]`)

/**
 * Asks for focus on a row's title link. It lands now when the row is on the
 * page, else when that row next renders (`takeRowFocus`), which is how a focus
 * request survives the route change that mounts the list again.
 */
export const requestRowFocus = (key: string): void => {
  wanted = key
  const link = linkOf(key)
  link?.focus()
  if (link && document.activeElement === link) wanted = null
}

/** True once for the row that was asked to take focus. */
export const takeRowFocus = (key: string): boolean => {
  if (wanted !== key) return false
  wanted = null
  return true
}
