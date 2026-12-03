'use client'

import { useTranslations } from 'next-intl'
import { useId } from 'react'

import { ResponsiveDialog } from '@/components/responsive-dialog'

import { CountedHeading } from './counted-heading'
import { OwnerRows, PersonRow } from './person-row'
import { ReviewersHeading } from './reviewer-list'
import { ReviewStatus } from './reviewer-rows'
import type { ItemThread } from './types'
import { useSheetLabels } from './use-sheet-labels'
import styles from './reviewer-rows.module.css'

/** Everyone on an item: its owners, then its assigned reviewers. Nothing is changed here. */
export function ThreadPeopleDialog({
  open,
  thread,
  onOpenChange,
  onCloseAutoFocus,
}: {
  open: boolean
  thread: ItemThread
  onOpenChange: (open: boolean) => void
  onCloseAutoFocus: (event: Event) => void
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox')
  const sheetLabels = useSheetLabels()
  const ownersId = useId()
  const reviewersId = useId()
  const { owners, reviewers } = thread
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('item.peopleTitle')}
      closeLabel={t('reviewers.close')}
      sheetLabels={sheetLabels}
      onCloseAutoFocus={onCloseAutoFocus}
    >
      <div className={styles.groups}>
        <section aria-labelledby={ownersId}>
          <CountedHeading
            id={ownersId}
            label={t('details.owners', { count: owners.length })}
            count={owners.length}
          />
          <OwnerRows owners={owners} />
        </section>
        <section aria-labelledby={reviewersId}>
          <ReviewersHeading id={reviewersId} count={reviewers.length} />
          <ul className={styles.list}>
            {reviewers.map((reviewer) => (
              <li key={`${reviewer.name}:${reviewer.assignedAt}`}>
                <PersonRow
                  member={reviewer}
                  status={<ReviewStatus reviewer={reviewer} thread={thread} />}
                />
              </li>
            ))}
          </ul>
        </section>
      </div>
    </ResponsiveDialog>
  )
}
