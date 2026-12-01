import { ArrowUpDown, Check } from 'lucide-react'
import { useFormatter, useLocale, useTranslations } from 'next-intl'

import { DropdownMenu, type DropdownItem } from '@/components/arc/dropdown-menu/dropdown-menu'
import { SearchField } from '@/components/arc/search-field/search-field'
import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import { isRtl, localeOf } from '@/i18n/routing'

import { SORTS, TYPE_FILTERS, type InboxView, type ListFilter } from './thread-model'
import styles from './inbox-list.module.css'

const VIEWS: readonly InboxView[] = ['all', 'unread', 'needs']

/** Search and sort on one row, the tabs with their counts on the next. */
export function ListHeader({
  filter,
  counts,
  onFilter,
}: {
  filter: ListFilter
  counts: Record<InboxView, number>
  onFilter: (filter: Partial<ListFilter>) => void
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox')
  const format = useFormatter()
  const locale = localeOf(useLocale())
  const mark = (on: boolean) => (on ? <Check size={14} aria-hidden="true" /> : undefined)

  const items: DropdownItem[] = [
    ...SORTS.map((sort) => ({
      label: t(`sort.${sort}`),
      trailing: mark(filter.sort === sort),
      onSelect: () => onFilter({ sort }),
    })),
    {
      label: t('sort.allTypes'),
      separatorBefore: true,
      trailing: mark(filter.type === null),
      onSelect: () => onFilter({ type: null }),
    },
    ...TYPE_FILTERS.map((type) => ({
      label: t(`types.${type}`),
      trailing: mark(filter.type === type),
      onSelect: () => onFilter({ type }),
    })),
  ]
  const sortName = t(`sort.${filter.sort}`)

  return (
    <div className={styles.listHeader}>
      <div className={styles.searchRow}>
        <div className={styles.searchWrap}>
          <SearchField
            label={t('search.label')}
            labelHidden
            placeholder={t('search.placeholder')}
            clearLabel={t('search.clear')}
            value={filter.query}
            onValueChange={(query) => onFilter({ query })}
            onKeyDown={(event) => {
              if (event.key !== 'Escape' || filter.query === '') return
              event.preventDefault()
              event.stopPropagation()
              onFilter({ query: '' })
            }}
          />
        </div>
        <DropdownMenu
          label={filter.type ? `${sortName} · ${t(`types.${filter.type}`)}` : sortName}
          icon={<ArrowUpDown size={16} aria-hidden="true" />}
          dir={isRtl(locale) ? 'rtl' : 'ltr'}
          align="end"
          items={items}
        />
      </div>
      <SegmentedControl
        className={styles.tabs}
        label={t('views.label')}
        value={filter.view}
        onValueChange={(view) => onFilter({ view: view as InboxView })}
        options={VIEWS.map((view) => ({
          value: view,
          label: t(`views.${view}`),
          accessory: <span className={styles.count}>{format.number(counts[view], 'digits')}</span>,
        }))}
      />
    </div>
  )
}
