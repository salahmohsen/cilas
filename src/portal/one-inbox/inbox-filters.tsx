import { useFormatter, useTranslations } from 'next-intl'

import { ChipGroup } from '@/components/arc/chip-group/chip-group'
import SegmentedControl from '@/components/arc/segmented-control/segmented-control'

import { flatRows, groupRows, TYPE_FILTERS, typeOf } from './thread-model'
import type { InboxView, TypeFilter } from './thread-model'
import type { InboxRow } from './types'
import styles from './one-inbox.module.css'

const VIEWS: readonly InboxView[] = ['all', 'open', 'unread', 'updates']

/** The views of the list, and one chip for each type that has a row. */
export function InboxFilters({
  rows,
  view,
  type,
  onView,
  onType,
}: {
  rows: readonly InboxRow[]
  view: InboxView
  type: TypeFilter | null
  onView: (view: InboxView) => void
  onType: (type: TypeFilter | null) => void
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox')
  const format = useFormatter()
  const count = (value: number) => format.number(value, 'digits')
  const types = TYPE_FILTERS.map((value) => ({
    value,
    total: rows.filter((row) => typeOf(row) === value).length,
  })).filter(({ total }) => total > 0)
  return (
    <div className={styles.filters}>
      <SegmentedControl
        label={t('views.label')}
        value={view}
        onValueChange={(next) => onView(next as InboxView)}
        touchTargets
        options={VIEWS.map((value) => ({
          value,
          label: t(`views.${value}`),
          accessory: (
            <span className={styles.count}>
              {count(flatRows(groupRows(rows, value, null)).length)}
            </span>
          ),
        }))}
      />
      <ChipGroup
        className={styles.chips}
        label={t('types.label')}
        multiple={false}
        value={type ? [type] : []}
        onValueChange={([next]) => onType((next as TypeFilter | undefined) ?? null)}
        options={types.map(({ value, total }) => ({
          value,
          label: `${t(`types.${value}`)} ${count(total)}`,
        }))}
      />
    </div>
  )
}
