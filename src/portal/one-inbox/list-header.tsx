import { ArrowUpDown, Check } from 'lucide-react'
import { useFormatter, useLocale, useTranslations } from 'next-intl'

import { DropdownMenu, type DropdownItem } from '@/components/arc/dropdown-menu/dropdown-menu'
import { SearchField } from '@/components/arc/search-field/search-field'
import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import { isRtl, localeOf } from '@/i18n/routing'

import { SORTS, shownTypes, type InboxView, type ListFilter, type RowType } from './thread-model'
import styles from './inbox-list.module.css'
import toolbarStyles from '../lists/toolbar.module.css'

const VIEWS: readonly InboxView[] = ['all', 'unread', 'needs']

/**
 * Search and sort on one row, the tabs with their counts on the next. With `types` (one pane, where the
 * header has no chips) the Sort menu also lists the types with an item, and choosing the one that is on clears it.
 */
export function ListHeader({
  filter,
  counts,
  onFilter,
  types,
}: {
  filter: ListFilter
  counts: Record<InboxView, number>
  onFilter: (filter: Partial<ListFilter>) => void
  types?: { counts: Record<RowType, number>; onType: (type: RowType | null) => void }
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox')
  const format = useFormatter()
  const locale = localeOf(useLocale())
  const mark = (on: boolean) => (on ? <Check size={14} aria-hidden="true" /> : undefined)

  const items: DropdownItem[] = SORTS.map((sort) => ({
    label: t(`sort.${sort}`),
    checked: filter.sort === sort,
    trailing: mark(filter.sort === sort),
    onSelect: () => onFilter({ sort }),
  }))
  if (types) {
    shownTypes(types.counts, filter.type).forEach((type, index) => {
      const on = filter.type === type
      items.push({
        label: t('typeChip', { type: t(`types.${type}`), n: types.counts[type] }),
        checked: on,
        trailing: mark(on),
        separatorBefore: index === 0,
        onSelect: () => types.onType(on ? null : type),
      })
    })
  }
  const sortName = t(`sort.${filter.sort}`)

  return (
    <div className={`${styles.listHeader} ${toolbarStyles.toolbar}`}>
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
              if (event.key !== 'Escape' || event.nativeEvent.isComposing || filter.query === '')
                return
              event.preventDefault()
              event.stopPropagation()
              onFilter({ query: '' })
            }}
          />
        </div>
        <DropdownMenu
          label={sortName}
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
