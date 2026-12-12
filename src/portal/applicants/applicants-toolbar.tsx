import { CalendarRange, GraduationCap, HandCoins } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useRef } from 'react'

import { Kbd } from '@/components/arc/kbd/kbd'
import { SearchField } from '@/components/arc/search-field/search-field'
import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import { useSlashFocus } from '@/lib/use-slash-focus'

import { FilterButton } from '@/portal/filters/filter-button'
import underline from '@/portal/theme/underline-tabs.module.css'
import styles from './applicants.module.css'
import {
  matches,
  type ApplicantCard,
  type Filters,
  type ReductionFilter,
  type Subject,
} from './model'
import type { GroupBy } from './query'

type Named = { id: number; title: string }

/**
 * Search, one button per filter and the grouping. The cycle always applies; it opens on
 * the active one. A count says what picking that value would show.
 */
export function ApplicantsToolbar({
  cards,
  filters,
  onFilters,
  onClear,
  subjects,
  cycles,
  activeCycle,
  group,
  onGroup,
}: {
  cards: readonly ApplicantCard[]
  filters: Filters
  onFilters: (next: Filters) => void
  /** Drops the search and every filter, back to the cycle the board opens on. */
  onClear: () => void
  /** The courses and programmes in view. */
  subjects: readonly Subject[]
  cycles: readonly Named[]
  activeCycle: number | null
  group: GroupBy
  onGroup: (next: GroupBy) => void
}): React.JSX.Element {
  const t = useTranslations('Portal.applicants')
  const search = useRef<HTMLInputElement>(null)
  useSlashFocus(search)

  const count = (next: Partial<Filters>) =>
    cards.filter((card) => matches(card, { ...filters, ...next }, activeCycle)).length
  // The active cycle is where the board opens, so it is not a filter to clear.
  const filtered =
    !!filters.query ||
    filters.subjects.length > 0 ||
    filters.reductions.length > 0 ||
    filters.cycle !== activeCycle

  return (
    <div className={styles.toolbar}>
      <div className={styles.tools}>
        <div className={styles.search}>
          <SearchField
            ref={search}
            label={t('search.label')}
            labelHidden
            placeholder={t('search.placeholder')}
            clearLabel={t('search.clear')}
            hint={<Kbd>/</Kbd>}
            value={filters.query}
            onValueChange={(query) => onFilters({ ...filters, query })}
          />
        </div>
        <div className={styles.fields} role="group" aria-label={t('filter.label')}>
          <FilterButton
            label={t('filter.course')}
            icon={<GraduationCap size={16} strokeWidth={1.75} aria-hidden />}
            values={filters.subjects}
            onChange={(next) => onFilters({ ...filters, subjects: next })}
            options={subjects.map((subject) => ({
              value: subject.key,
              label: subject.title,
              note: subject.kind === 'programme' ? t('card.programme') : undefined,
              count: count({ subjects: [subject.key] }),
            }))}
          />
          <FilterButton
            label={t('filter.reduction')}
            icon={<HandCoins size={16} strokeWidth={1.75} aria-hidden />}
            values={filters.reductions}
            onChange={(next) => onFilters({ ...filters, reductions: next as ReductionFilter[] })}
            options={(['needs', 'full'] as const).map((value) => ({
              value,
              label: t(`filter.${value}`),
              count: count({ reductions: [value] }),
            }))}
          />
          {/* Applications for programmes alone name no cycle. A board shows one cycle, so this is a single choice. */}
          {cycles.length ? (
            <FilterButton
              single
              label={t('filter.cycle')}
              icon={<CalendarRange size={16} strokeWidth={1.75} aria-hidden />}
              values={filters.cycle === activeCycle ? [] : [String(filters.cycle)]}
              // A course belongs to one cycle, so a new cycle drops the course filter.
              onChange={([cycle]) =>
                onFilters({
                  ...filters,
                  subjects: [],
                  cycle: cycle === undefined ? activeCycle : Number(cycle),
                })
              }
              options={cycles.map((cycle) => ({
                value: String(cycle.id),
                label: cycle.title,
                count: count({ subjects: [], cycle: cycle.id }),
              }))}
            />
          ) : null}
          {filtered ? (
            <button type="button" className={styles.clear} onClick={onClear}>
              {t('filter.clearAll')}
            </button>
          ) : null}
        </div>
        <div className={styles.group}>
          <SegmentedControl
            label={t('view.label')}
            touchTargets
            className={underline.tabs}
            value={group}
            onValueChange={(value) => onGroup(value as GroupBy)}
            options={[
              { value: 'status', label: t('view.status') },
              { value: 'course', label: t('view.course') },
            ]}
          />
        </div>
      </div>
    </div>
  )
}
