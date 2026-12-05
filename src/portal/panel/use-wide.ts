import { useSyncExternalStore } from 'react'

/** Wider than this a board has columns side by side and the item panel is a side drawer; board.module.css and item-panel.module.css break at the same 613px. */
const WIDE = '(width > 613px)'
const subscribeWide = (change: () => void) => {
  const media = matchMedia(WIDE)
  media.addEventListener('change', change)
  return () => media.removeEventListener('change', change)
}
const isWide = () => matchMedia(WIDE).matches
const yes = () => true

/** Whether the window is wide enough for a side drawer. The server renders wide. */
export const useWide = (): boolean => useSyncExternalStore(subscribeWide, isWide, yes)
