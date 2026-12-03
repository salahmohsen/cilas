'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useEffectEvent, useRef } from 'react'

import { Dialog, DialogContent } from '@/components/arc/dialog/dialog'

import styles from './details.module.css'

/**
 * The draft of an item as the site will show it, in a large dialog: the page
 * `/api/preview` opens in draft mode, the same one the dashboard's live
 * preview shows. Full screen on a phone. `onEnd` runs when an open preview
 * ends: closed, or unmounted while open (the reader left, or a refresh took
 * the preview link away). The Inbox turns draft mode off there, so the
 * reader's other tabs read the site as published.
 */
export function PreviewDialog({
  open,
  title,
  src,
  onOpenChange,
  onEnd,
}: {
  open: boolean
  title: string
  src: string
  onOpenChange: (open: boolean) => void
  onEnd: () => void
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox.preview')
  const end = useEffectEvent(onEnd)
  const live = useRef(false)
  useEffect(() => {
    if (!open) return
    live.current = true
    return () => {
      live.current = false
      // Strict Mode runs a cleanup and a setup at once on mount: only a cleanup that no setup
      // follows ends the preview.
      queueMicrotask(() => {
        if (!live.current) end()
      })
    }
  }, [open])
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={styles.previewDialog}
        bodyClassName={styles.previewBody}
        title={t('title', { title })}
        closeLabel={t('close')}
      >
        <iframe className={styles.previewFrame} src={src} title={t('frame', { title })} />
      </DialogContent>
    </Dialog>
  )
}
