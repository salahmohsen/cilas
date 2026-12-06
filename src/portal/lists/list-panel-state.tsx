'use client'

import { createContext, use, useState, type ReactNode } from 'react'

type PanelState = {
  /** The document the side panel showed last, so the header toggle opens it again. */
  lastId: number | null
  setLastId: (id: number) => void
}

const PanelStateContext = createContext<PanelState | null>(null)

/** Holds what the list's side panel and its header toggle share. */
export function PanelStateProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [lastId, setLastId] = useState<number | null>(null)
  return <PanelStateContext value={{ lastId, setLastId }}>{children}</PanelStateContext>
}

export const usePanelState = (): PanelState => {
  const value = use(PanelStateContext)
  if (!value) throw new Error('usePanelState needs a PanelStateProvider around it')
  return value
}
