/**
 * Where focus goes after a decision, a closed panel or an undo. A card leaves its lane
 * with the element that had focus, so the board has to be told where to put it.
 */
import { useEffect, useRef, type RefObject } from 'react'

import type { BoardHandle } from '@/components/board/ui/board'
import type { ChoiceDecision } from '@/forms/application-status'

export type FocusTarget = {
  /** The card to focus. Null, or gone, means the heading of the column. */
  item: string | null
  column: ChoiceDecision
}

export function useReturnFocus(board: RefObject<BoardHandle | null>) {
  const target = useRef<FocusTarget | null>(null)
  // Focus moved by code shows its ring only when the reader's last input was a key.
  const byKeyboard = useRef(true)
  useEffect(() => {
    const key = () => {
      byKeyboard.current = true
    }
    const pointer = () => {
      byKeyboard.current = false
    }
    document.addEventListener('keydown', key, true)
    document.addEventListener('pointerdown', pointer, true)
    return () => {
      document.removeEventListener('keydown', key, true)
      document.removeEventListener('pointerdown', pointer, true)
    }
  }, [])
  // `focusVisible` is not in TypeScript's FocusOptions yet. A browser without it ignores it.
  const ring = (): FocusOptions & { focusVisible: boolean } => ({
    focusVisible: byKeyboard.current,
  })
  /** Once: a second call, like the panel's close after its exit, finds nothing to do. */
  const apply = () => {
    const wanted = target.current
    target.current = null
    if (!wanted) return
    if (wanted.item && board.current?.focusItem(wanted.item, ring())) return
    board.current?.focusColumn(wanted.column, ring())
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
      requestAnimationFrame(() => {
        const active = document.activeElement
        const held = active?.closest('[data-board-item]')?.getAttribute('data-board-item')
        if (active && active !== document.body && held !== key) return
        board.current?.focusItem(key, ring())
      })
    },
  }
}
