import { ChevronDown, ChevronLeft, ChevronUp, ExternalLink, PanelRight } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { ReactNode, Ref } from 'react'

import { Button } from '@/components/arc/button/button'
import buttonStyles from '@/components/arc/button/button.module.css'

import type { RowType } from './thread-model'
import { TypeIcon } from './type-icon'
import type { ItemStatus } from './types'
import styles from './thread.module.css'

/** The type of the open item: its glyph and its word. */
export function TypeLabel({ type }: { type: RowType }): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox.types')
  return (
    <span className={styles.type}>
      <TypeIcon type={type} size={14} />
      {t(type)}
    </span>
  )
}

export type DetailsButton = {
  status: ItemStatus
  ref: Ref<HTMLButtonElement>
  expanded: boolean
  /** With room for the Details column the button shows and hides it; else it opens an overlay. */
  column: { id: string } | null
  onPress: () => void
  onIntent: () => void
}

/**
 * The header of the open item. One slim row: the way around the list (back,
 * previous, next, the place in it), then the buttons of the item. Then the
 * title, and one line of what the item is, which the caller writes.
 */
export function ItemHeader({
  title,
  position,
  details,
  dashboardHref,
  children,
  onBack,
  onPrevious,
  onNext,
}: {
  title: string
  /** The place of the item among the shown rows, from 1; absent when it is not among them. */
  position: { at: number; of: number } | null
  /** Opens Details where it has no column. */
  details?: DetailsButton
  dashboardHref?: string
  children?: ReactNode
  onBack: () => void
  onPrevious: (() => void) | undefined
  onNext: (() => void) | undefined
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox')
  return (
    <header className={styles.itemHeader}>
      <div className={styles.bar}>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={styles.back}
          aria-label={t('item.back')}
          onClick={onBack}
        >
          <ChevronLeft className={styles.backIcon} size={18} aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={styles.step}
          aria-label={t('item.previous')}
          disabled={!onPrevious}
          onClick={onPrevious}
        >
          <ChevronUp size={16} aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={styles.step}
          aria-label={t('item.next')}
          disabled={!onNext}
          onClick={onNext}
        >
          <ChevronDown size={16} aria-hidden="true" />
        </Button>
        {position && <span className={styles.position}>{t('item.position', position)}</span>}
        <span className={styles.grow} />
        {details && (
          <Button
            ref={details.ref}
            type="button"
            variant="secondary"
            size="sm"
            data-inbox-status-button
            aria-haspopup={details.column ? undefined : 'dialog'}
            aria-controls={details.column?.id}
            aria-expanded={details.expanded}
            aria-label={
              details.column
                ? t(details.expanded ? 'item.hideDetails' : 'item.showDetails')
                : t('item.statusButton', { status: t(`status.${details.status}`) })
            }
            aria-keyshortcuts="I"
            onClick={details.onPress}
            onPointerEnter={details.onIntent}
            onPointerDown={details.onIntent}
            onFocus={details.onIntent}
          >
            <PanelRight size={16} aria-hidden="true" />
          </Button>
        )}
        {dashboardHref && (
          <a
            href={dashboardHref}
            target="_blank"
            rel="noopener"
            aria-label={t('item.openDashboard')}
            className={`${buttonStyles.button} ${buttonStyles.secondary} ${buttonStyles.sm}`}
          >
            <ExternalLink size={16} aria-hidden="true" />
            <span className={styles.dashboardLabel}>{t('item.openDashboard')}</span>
          </a>
        )}
      </div>
      <div className={styles.itemTitle}>
        <h2 tabIndex={-1} dir="auto" data-inbox-focus="title">
          {title}
        </h2>
        <div className={styles.itemMeta}>{children}</div>
      </div>
    </header>
  )
}
