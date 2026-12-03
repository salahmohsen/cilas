import { useEffect, useRef, type RefObject } from 'react'

export type Attention = 'hover' | 'focus'

type Handlers = {
  onAttend: (cause: Attention, on: boolean) => void
  onEscape: () => void
  onPress: () => void
}

/**
 * Hover, focus, a press and Escape on the whole card. The board owns the card element, so a
 * part drawn inside it listens on that element. The listeners go with the part, and
 * what it started ends then, so a card that moves leaves no pause behind.
 */
export function useCardAttention(inside: RefObject<HTMLElement | null>, handlers: Handlers) {
  const latest = useRef(handlers)
  useEffect(() => {
    latest.current = handlers
  })
  useEffect(() => {
    const card = inside.current?.closest<HTMLElement>('[data-board-item]')
    if (!card) return
    // A tap focuses the card, and the ring's first tap is what pauses on touch.
    let touching = false
    const tell = (cause: Attention, on: boolean) => latest.current.onAttend(cause, on)
    const listeners = {
      pointerdown: (event: PointerEvent) => {
        touching = event.pointerType === 'touch'
        latest.current.onPress()
      },
      // A move, not an enter: a card that arrives under a still pointer is not hovered.
      pointermove: (event: PointerEvent) => {
        if (event.pointerType !== 'touch') tell('hover', true)
      },
      pointerleave: () => tell('hover', false),
      pointercancel: () => {
        touching = false
      },
      click: () => {
        touching = false
      },
      focusin: () => {
        if (!touching) tell('focus', true)
      },
      focusout: (event: FocusEvent) => {
        if (!card.contains(event.relatedTarget as Node | null)) tell('focus', false)
      },
      keydown: (event: KeyboardEvent) => {
        if (event.key === 'Escape' && !card.dataset.lifted) latest.current.onEscape()
      },
    }
    const entries = Object.entries(listeners) as [string, EventListener][]
    for (const [type, listener] of entries) card.addEventListener(type, listener)
    return () => {
      for (const [type, listener] of entries) card.removeEventListener(type, listener)
      tell('hover', false)
      tell('focus', false)
    }
  }, [inside])
}
