import { ChevronDown, ChevronLeft, ChevronUp, ExternalLink } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { ReactNode, Ref } from 'react'

import { Button } from '@/components/arc/button/button'
import buttonStyles from '@/components/arc/button/button.module.css'

import type { TypeFilter } from './thread-model'
import { TypeIcon } from './type-icon'
import type { ItemStatus } from './types'
import styles from './thread.module.css'

/** The status button also shows beside the docked Details column. */
const STATUS_BUTTON_WHEN_DOCKED = false

export type StatusButton = {
  status: ItemStatus
  ref: Ref<HTMLButtonElement>
  expanded: boolean
  onOpen: () => void
  onIntent: () => void
}

/** The title of the open item, with its type, its owners and the ways around it. */
export function ItemHeader({
  title,
  type,
  children,
  statusButton,
  dashboardHref,
  onBack,
  onPrevious,
  onNext,
}: {
  title: string
  type: TypeFilter | 'update'
  /** What stands after the type: owners, or an age. */
  children?: ReactNode
  /** Opens Details where it has no column. */
  statusButton?: StatusButton
  dashboardHref?: string
  onBack: () => void
  onPrevious: (() => void) | undefined
  onNext: (() => void) | undefined
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox')
  return (
    <header className={styles.itemHeader}>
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
      <div className={styles.itemTitle}>
        <h2 tabIndex={-1} dir="auto" data-inbox-focus="title">
          {title}
        </h2>
        <div className={styles.itemMeta}>
          <span className={styles.type}>
            <TypeIcon type={type} size={14} />
            {t(`types.${type}`)}
          </span>
          {children}
          {statusButton && (
            <button
              ref={statusButton.ref}
              type="button"
              className={styles.statusButton}
              data-status={statusButton.status}
              data-docked={STATUS_BUTTON_WHEN_DOCKED || undefined}
              data-inbox-status-button
              aria-haspopup="dialog"
              aria-expanded={statusButton.expanded}
              aria-label={t('item.statusButton', { status: t(`status.${statusButton.status}`) })}
              aria-keyshortcuts="I"
              onClick={statusButton.onOpen}
              onPointerEnter={statusButton.onIntent}
              onPointerDown={statusButton.onIntent}
              onFocus={statusButton.onIntent}
            >
              {t(`status.${statusButton.status}`)}
              <ChevronDown size={14} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
      <div className={styles.itemActions}>
        {dashboardHref && (
          <a
            href={dashboardHref}
            target="_blank"
            rel="noopener"
            aria-label={t('item.openDashboard')}
            className={`${buttonStyles.button} ${buttonStyles.secondary} ${buttonStyles.sm} ${styles.dashboard}`}
          >
            <ExternalLink size={14} aria-hidden="true" />
            <span className={styles.dashboardLabel}>{t('item.openDashboard')}</span>
          </a>
        )}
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
      </div>
    </header>
  )
}
