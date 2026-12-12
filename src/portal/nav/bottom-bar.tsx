'use client'

import { useEffect, useRef, useState } from 'react'

import type { AdminView } from '@/access'
import { preloadable } from '@/lib/preloadable'
import { usePortalSignOut } from '@/portal/pending/sign-out'

import { BarNav } from './bar-nav'
import { WIDE } from './breakpoint'
import type { PortalNavItem } from './portal-nav'
import type { SpaceLink } from './space-links'

const MoreSheet = preloadable(() => import('./more-sheet').then((m) => m.MoreSheet))

/**
 * Under 700px: the bar (`bar-nav.tsx`) and the More sheet it opens. The sheet
 * closes when the window grows to the sidebar layout.
 */
export function BottomBar({
  items,
  spaces,
  view = null,
}: {
  items: PortalNavItem[]
  spaces: SpaceLink[]
  view?: AdminView | null
}) {
  const signOut = usePortalSignOut()
  const more = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  // Kept mounted after the first open, so the sheet plays its exit.
  const [opened, setOpened] = useState(false)
  useEffect(() => {
    if (!open) return
    const wide = matchMedia(WIDE)
    const close = () => {
      if (wide.matches) setOpen(false)
    }
    wide.addEventListener('change', close)
    return () => wide.removeEventListener('change', close)
  }, [open])
  const sheetItems = items.filter((item) => item.group !== 'top')
  return (
    <>
      <BarNav
        items={items.filter((item) => item.group === 'top')}
        sheet={{ items: sheetItems, spaces }}
        more={{
          ref: more,
          open,
          onIntent: MoreSheet.preload,
          onOpen: () => {
            setOpened(true)
            setOpen(true)
          },
        }}
      />
      {opened && (
        <MoreSheet
          open={open}
          onOpenChange={setOpen}
          items={sheetItems}
          spaces={spaces}
          view={view}
          returnFocus={more}
          onSignOut={signOut}
        />
      )}
    </>
  )
}
