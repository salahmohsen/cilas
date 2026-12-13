import { ArrowUpDown, Check } from 'lucide-react'
import { useFormatter, useLocale, useTranslations } from 'next-intl'
import { useRef } from 'react'

import { DropdownMenu, type DropdownItem } from '@/components/arc/dropdown-menu/dropdown-menu'
import { Kbd } from '@/components/arc/kbd/kbd'
import { SearchField } from '@/components/arc/search-field/search-field'
import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import { isRtl, localeOf } from '@/i18n/routing'

import { SORTS, shownTypes, type InboxView, type ListFilter, type RowType } from './thread-model'
import styles from './inbox-list.module.css'
import toolbarStyles from '../lists/toolbar.module.css'
import underline from '../theme/underline-tabs.module.css'
import { useSlashFocus } from '@/lib/use-slash-focus'

const VIEWS: readonly InboxView[] = ['all', 'unread', 'needs']

/**
 * Search and sort on one row, the tabs with their counts on the next. With `types` (short of the docked room,
 * where the header's chips are hidden or may scroll) the Sort menu also lists the types with an item, and
 * choosing the one that is on clears it.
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
  const search = useRef<HTMLInputElement>(null)
  useSlashFocus(search)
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
            ref={search}
            hint={<Kbd>/</Kbd>}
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
          trigger={
            <button type="button" data-toolbar-filter>
              <ArrowUpDown size={16} strokeWidth={1.75} aria-hidden="true" />
              <span>{sortName}</span>
            </button>
          }
          dir={isRtl(locale) ? 'rtl' : 'ltr'}
          align="end"
          items={items}
        />
      </div>
      <SegmentedControl
        className={`${underline.tabs} ${styles.tabs}`}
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
