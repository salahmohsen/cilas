'use client'

import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'

import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'

import styles from './space.module.css'
import { useSheetNames } from './use-sheet-labels'

/** A space's About facts in a sheet, the same one wherever the space's menu is. */
export function AboutSheet({
  open,
  onOpenChange,
  onCloseAutoFocus,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCloseAutoFocus: (event: Event) => void
  children: ReactNode
}) {
  const t = useTranslations('Spaces')
  const names = useSheetNames()
  return (
    <BottomSheet
      title={t('about')}
      {...names}
      detents={[0.6, 0.92]}
      open={open}
      onOpenChange={onOpenChange}
      onCloseAutoFocus={onCloseAutoFocus}
    >
      <div className={styles.column}>{children}</div>
    </BottomSheet>
  )
}
