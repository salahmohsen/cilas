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

/** The token of a focus request that is not a row: the page heading. */
export const HEADING_FOCUS = 'review:heading'

let wanted: { token: string; at: number } | null = null
/** A request that no render picked up within this time is dropped, so it never steals focus later. */
const REQUEST_MS = 3000

const FALLBACK = '[data-review-pane-title]'

/** Moves focus to the target of `token` when it is on the page. True when it landed. */
export const focusToken = (token: string): boolean => {
  const selector =
    token === HEADING_FOCUS ? '[data-review-heading]' : `[data-review-link="${CSS.escape(token)}"]`
  for (const candidate of [selector, FALLBACK]) {
    const target = document.querySelector<HTMLElement>(candidate)
    target?.focus()
    if (target && document.activeElement === target) return true
    if (token === HEADING_FOCUS) return false
  }
  return false
}

/**
 * Asks for focus on a row's title link (or the page heading). It lands now when
 * the target is on the page, and again when the target next renders
 * (`takeFocus`): a route change that mounts the page anew drops the focus that
 * landed first. On a phone the list is hidden, so a row falls back to the
 * pane's title.
 */
export const requestFocus = (token: string): void => {
  wanted = { token, at: Date.now() }
  focusToken(token)
}

/** True once for the token that was asked to take focus, while the request is fresh. */
export const takeFocus = (token: string): boolean => {
  if (wanted?.token !== token) return false
  const fresh = Date.now() - wanted.at < REQUEST_MS
  wanted = null
  return fresh
}
