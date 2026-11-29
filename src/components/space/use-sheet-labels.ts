import { useTranslations } from 'next-intl'
import type { ComponentProps } from 'react'

import type { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'

/** The names and announcements of a sheet's height control, in the page's language. */
export function useSheetLabels(): NonNullable<ComponentProps<typeof BottomSheet>['labels']> {
  const t = useTranslations('SpacePost')
  return {
    expand: t('sheetExpand'),
    collapse: t('sheetCollapse'),
    expanded: t('sheetExpanded'),
    collapsed: t('sheetCollapsed'),
    height: (percent) => t('sheetHeight', { percent }),
  }
}

/** Every control name of a sheet that closes with a plain "Close". */
export function useSheetNames() {
  const t = useTranslations('Portal.sheet')
  return { closeLabel: t('close'), labels: useSheetLabels() }
}
