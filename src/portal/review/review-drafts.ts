/**
 * What an admin typed into a decision, kept per copy of a document: the pending
 * key and the `updatedAt` the admin saw (`draftId`). A pane forgets its form
 * when the route changes, and Undo must bring the note and the selects back as
 * they were. A new submission has a new `updatedAt`, so it starts empty and an
 * old note can never reach it. The selects keep only what the admin chose: an
 * untouched one reads its start from the copy on screen.
 * A server refusal that names a field waits here too, for the pane to show it.
 */
export type Draft = {
  note: string
  tier?: 'community' | 'public'
  cycle?: string
}

/** What a 400 said: the field it names, and its own words when it had them. */
export type Refusal = { field: string; message: string | null; updatedAt: string | null }

const drafts = new Map<string, Draft>()
const refusals = new Map<string, Refusal>()
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((listener) => listener())

export const draftId = (key: string, updatedAt: string) => `${key}@${updatedAt}`

export const draftOf = (id: string): Draft | null => drafts.get(id) ?? null

export const saveDraft = (id: string, draft: Draft): void => {
  drafts.set(id, draft)
}

/** The refusal of this item on the copy the pane shows. One for another copy is stale and is not shown. */
export const refusalOf = (key: string, updatedAt: string): Refusal | null => {
  const refusal = refusals.get(key)
  return refusal && refusal.updatedAt === updatedAt ? refusal : null
}

export const setRefusal = (key: string, refusal: Refusal | null): void => {
  if (refusal === null) refusals.delete(key)
  else refusals.set(key, refusal)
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

let wanted: { token: string; path: string | null; at: number } | null = null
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
 * Lands the focus a request waited for. The router moves focus too when it shows
 * a page, so if focus ends on the page body one frame later, it lands again.
 */
export const landFocus = (token: string): void => {
  focusToken(token)
  requestAnimationFrame(() => {
    if (document.activeElement === document.body) focusToken(token)
  })
}

/**
 * Asks for focus on a row's title link (or the page heading). It lands now when
 * the target is on the page. A decision also changes the route, and the page
 * that shows then mounts its rows anew and drops that focus, so the request
 * stays until a render on the destination `path` (the route without the
 * locale) takes it (`takeFocus`). On a phone the list is hidden, so a row
 * falls back to the pane's title.
 */
export const requestFocus = (token: string, path: string | null = null): void => {
  wanted = { token, path, at: Date.now() }
  focusToken(token)
}

/**
 * True once for the token that was asked to take focus: while the request is
 * fresh, and only on the route it names, so a render before the route changed
 * does not use it up.
 */
export const takeFocus = (token: string): boolean => {
  if (wanted?.token !== token) return false
  if (Date.now() - wanted.at >= REQUEST_MS) {
    wanted = null
    return false
  }
  if (wanted.path !== null && !location.pathname.endsWith(wanted.path)) return false
  wanted = null
  return true
}
