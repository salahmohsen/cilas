'use client'

import type { ComponentProps } from 'react'

import { spaceSettingsSetAction } from '@/lib/space-actions'

import { SpaceMenu, type SettingsProps } from './space-menu'

/** The space menu, saving the settings through the space settings server action. */
export function ConnectedSpaceMenu({
  settings,
  ...props
}: Omit<ComponentProps<typeof SpaceMenu>, 'settings'> & {
  settings: Omit<SettingsProps, 'save'> | null
}) {
  return (
    <SpaceMenu
      {...props}
      settings={
        settings && { ...settings, save: (form) => spaceSettingsSetAction({ status: 'ok' }, form) }
      }
    />
  )
}
