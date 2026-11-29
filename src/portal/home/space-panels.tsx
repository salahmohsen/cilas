'use client'

import { useLocale, useTranslations } from 'next-intl'
import { createContext, use, useRef, useState, type ReactNode } from 'react'

import type { loadSpacePanel, SpacePanelData } from '@/actions/load-space-panel'
import { preloadable } from '@/lib/preloadable'
import type { preferenceSetAction, SpacesWriteState } from '@/lib/space-actions'
import type { SpacePanel } from '@/lib/space-menu'
import { announce } from '@/portal/feedback/announce'

const SpacePanelView = preloadable(
  () => import('./space-panel-view').then((m) => m.SpacePanelView),
  { name: 'SpacePanelView' },
)

/**
 * The server actions the panels call, as one value. A browser test cannot load
 * one, so the host puts them in (`ConnectedSpacePanels` in the app).
 */
export type SpacePanelActions = {
  loadSpacePanel: typeof loadSpacePanel
  saveSettings: (form: FormData) => Promise<SpacesWriteState>
  saveDigest: typeof preferenceSetAction
}

type Opener = HTMLElement | SVGElement | null

type Asked = {
  /** New for each ask, so every opening reads again and starts a fresh panel. */
  key: number
  space: number
  panel: SpacePanel
  back: Opener
  open: boolean
  data: SpacePanelData | null
  failed: boolean
}

type SpacePanels = {
  /** Reads a space's panel, then opens it where the reader is. Closing it gives focus to `back`. */
  open: (space: number, panel: SpacePanel, back: Opener) => void
  preload: () => void
  /** How far a panel of `space` has come while there is none to show yet. */
  statusOf: (space: number) => 'opening' | 'failed' | null
}

const SpacePanelsContext = createContext<SpacePanels | null>(null)

/** Only a component inside `SpacePanelsProvider` may call it. */
export const useSpacePanels = (): SpacePanels => {
  const panels = use(SpacePanelsContext)
  if (!panels) throw new Error('useSpacePanels needs a SpacePanelsProvider above it')
  return panels
}

/** The one place a space's panels show on a page other than the space's own. */
export function SpacePanelsProvider({
  actions,
  children,
}: {
  actions: SpacePanelActions
  children: ReactNode
}) {
  const t = useTranslations('Portal.home')
  const locale = useLocale()
  const [asked, setAsked] = useState<Asked | null>(null)
  const latest = useRef(0)
  const read = (space: number, panel: SpacePanel) =>
    actions.loadSpacePanel(space, panel, locale).then(
      (result) => (result.ok ? result.data : null),
      () => null,
    )
  const open: SpacePanels['open'] = (space, panel, back) => {
    const key = ++latest.current
    SpacePanelView.preload()
    setAsked({ key, space, panel, back, open: true, data: null, failed: false })
    void read(space, panel).then((data) => {
      if (!data && latest.current === key) announce(t('panelFailed'))
      setAsked((now) => (now?.key === key ? { ...now, data, failed: !data } : now))
    })
  }
  /** A saved form shows what is stored now, so the panel reads again. */
  const save = (key: number, space: number) => async (form: FormData) => {
    const result = await actions.saveSettings(form)
    if (result.status === 'ok') {
      const data = await read(space, 'settings')
      if (data) setAsked((now) => (now?.key === key ? { ...now, data } : now))
    }
    return result
  }
  const panels: SpacePanels = {
    open,
    preload: SpacePanelView.preload,
    statusOf: (space) => {
      if (asked?.space !== space || asked.data) return null
      return asked.failed ? 'failed' : 'opening'
    },
  }
  return (
    <SpacePanelsContext value={panels}>
      {children}
      {asked?.data && (
        <SpacePanelView
          key={asked.key}
          data={asked.data}
          save={save(asked.key, asked.space)}
          saveDigest={actions.saveDigest}
          open={asked.open}
          onOpenChange={(next) => setAsked((now) => now && { ...now, open: next })}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            asked.back?.focus()
          }}
        />
      )}
    </SpacePanelsContext>
  )
}
