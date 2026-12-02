'use client'

import { useTranslations } from 'next-intl'

import { Dialog, DialogContent } from '@/components/arc/dialog/dialog'

import styles from './details.module.css'

/**
 * The draft of an item as the site will show it, in a large dialog: the page
 * `/api/preview` opens in draft mode, the same one the dashboard's live
 * preview shows. Full screen on a phone. Closing it turns draft mode off
 * (`onOpenChange`), so the reader's other tabs read the site as published.
 */
export function PreviewDialog({
  open,
  title,
  src,
  onOpenChange,
}: {
  open: boolean
  title: string
  src: string
  onOpenChange: (open: boolean) => void
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox.preview')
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
