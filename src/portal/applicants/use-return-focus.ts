/**
 * Where focus goes after a decision, a closed panel or an undo. A card leaves its lane
 * with the element that had focus, so the board has to be told where to put it.
 */
import { useRef, type RefObject } from 'react'

import type { BoardHandle } from '@/components/board/ui/board'
import type { ChoiceDecision } from '@/forms/application-status'

export type FocusTarget = {
  /** The card to focus. Null, or gone, means the heading of the column. */
  item: string | null
  column: ChoiceDecision
}

export function useReturnFocus(board: RefObject<BoardHandle | null>) {
  const target = useRef<FocusTarget | null>(null)
  /** Once: a second call, like the panel's close after its exit, finds nothing to do. */
  const apply = () => {
    const wanted = target.current
    target.current = null
    if (!wanted) return
    if (wanted.item && board.current?.focusItem(wanted.item)) return
    board.current?.focusColumn(wanted.column)
  }
  return {
    remember(next: FocusTarget) {
      target.current = next
    },
    apply,
    /** After the board has drawn the change. */
    applySoon: () => {
      requestAnimationFrame(apply)
    },
    /** A card that came back takes focus only if the reader had not gone elsewhere. */
    restore(key: string) {
      const active = document.activeElement
      const held = active?.closest('[data-board-item]')?.getAttribute('data-board-item')
      if (active && active !== document.body && held !== key) return
      requestAnimationFrame(() => board.current?.focusItem(key))
    },
  }
}
