'use client'

import { PopupList } from '@payloadcms/ui'

import { preloadable } from '@/lib/preloadable'

export const HeldDeleteDialog = preloadable(() =>
  import('./held-delete-dialog').then((m) => m.HeldDeleteDialog),
)

/**
 * "Delete (waits for review)" in a session's menu. The menu closes on the
 * press, so the host keeps the dialog (`HeldDeleteDialog`) outside it.
 */
export function HeldDeleteItem({ label, onAsk }: { label: string; onAsk: () => void }) {
  return (
    <div
      onPointerEnter={HeldDeleteDialog.preload}
      onPointerDown={HeldDeleteDialog.preload}
      onFocus={HeldDeleteDialog.preload}
    >
      <PopupList.Button onClick={onAsk}>{label}</PopupList.Button>
    </div>
  )
}
