'use client'

import type { ReactNode } from 'react'

import { loadSpacePanel } from '@/actions/load-space-panel'
import { preferenceSetAction, spaceSettingsSetAction } from '@/lib/space-actions'

import { SpacePanelsProvider, type SpacePanelActions } from './space-panels'

const actions = {
  loadSpacePanel,
  saveSettings: (form) => spaceSettingsSetAction({ status: 'ok' }, form),
  saveDigest: preferenceSetAction,
} satisfies SpacePanelActions

/** The panels' server actions, the real ones: wrap a host where the app mounts it. */
export function ConnectedSpacePanels({ children }: { children: ReactNode }) {
  return <SpacePanelsProvider actions={actions}>{children}</SpacePanelsProvider>
}
