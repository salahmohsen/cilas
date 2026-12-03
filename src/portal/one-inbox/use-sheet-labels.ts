'use client'

import { useTranslations } from 'next-intl'

/** The words of a bottom sheet of the Inbox, for its grabber and its heights. */
export const useSheetLabels = () => {
  const t = useTranslations('Portal.oneInbox.details')
  return {
    expand: t('sheetExpand'),
    collapse: t('sheetCollapse'),
    expanded: t('sheetExpanded'),
    collapsed: t('sheetCollapsed'),
    height: (percent: number) => t('sheetHeight', { percent }),
  }
}
