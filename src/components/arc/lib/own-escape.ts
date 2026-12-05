/**
 * An element with `data-own-escape` handles Escape itself, for example a field with an open list.
 * A modal hears the key first (Radix listens in the capture phase), so `stopPropagation` in the field
 * is too late: the modal asks this and stays open.
 */
export const fromOwnEscape = (event: { target: EventTarget | null }) =>
  event.target instanceof Element && event.target.closest('[data-own-escape]') !== null
