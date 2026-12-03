'use client'

import { useLocale, useTranslations } from 'next-intl'
import type { ReactNode } from 'react'

import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'
import { Drawer, DrawerContent } from '@/components/arc/drawer/drawer'
import { isRtl, localeOf } from '@/i18n/routing'

import { useSheetLabels } from './use-sheet-labels'
import styles from './details.module.css'
import history from './history-list.module.css'

/** Details when there is no room for the column: a drawer beside the thread, a sheet on one pane. */
export function DetailsOverlay({
  open,
  sheet,
  onOpenChange,
  onCloseAutoFocus,
  children,
}: {
  open: boolean
  sheet: boolean
  onOpenChange: (open: boolean) => void
  onCloseAutoFocus: (event: Event) => void
  children: ReactNode
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox.details')
  const locale = localeOf(useLocale())
  const sheetLabels = useSheetLabels()
  if (sheet) {
    return (
      <BottomSheet
        open={open}
        onOpenChange={onOpenChange}
        onCloseAutoFocus={onCloseAutoFocus}
        title={t('title')}
        detents={[0.82]}
        closeLabel={t('close')}
        className={history.touch}
        labels={sheetLabels}
      >
        {children}
      </BottomSheet>
    )
  }
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent
        title={t('title')}
        side={isRtl(locale) ? 'left' : 'right'}
        closeLabel={t('close')}
        className={styles.drawer}
        aria-describedby={undefined}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        {children}
      </DrawerContent>
    </Drawer>
  )
}
