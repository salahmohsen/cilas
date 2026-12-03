import { useState } from 'react'

/** An overlay that loads on its first use, and then stays mounted so it can leave. */
export const useOverlay = () => {
  const [{ open, used }, set] = useState({ open: false, used: false })
  return {
    open,
    used,
    show: () => set({ open: true, used: true }),
    change: (next: boolean) => set((was) => ({ open: next, used: was.used || next })),
  }
}
