import { CalendarRange, GraduationCap, HandCoins } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect, useRef } from 'react'

import { Kbd } from '@/components/arc/kbd/kbd'
import { SearchField } from '@/components/arc/search-field/search-field'
import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import { isModalOpen } from '@/portal/pending/modal-open'

import { ApplicantFilter } from './applicant-filter'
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

/** Where "/" is text, or belongs to what is open. */
const TAKES_KEYS =
  'input, textarea, select, [contenteditable="true"], [role="dialog"], [role="menu"]'

function useSlashFocus(field: React.RefObject<HTMLInputElement | null>) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.defaultPrevented) return
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if ((event.target as Element).closest(TAKES_KEYS)) return
      if (isModalOpen()) return
      event.preventDefault()
      field.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [field])
}

/**
 * Search, one button per filter and the grouping. The cycle always applies; it opens on
 * the active one. A count says what picking that value would show.
 */
export function ApplicantsToolbar({
  cards,
  filters,
  onFilters,
  subjects,
  cycles,
  activeCycle,
  group,
  onGroup,
}: {
  cards: readonly ApplicantCard[]
  filters: Filters
  onFilters: (next: Filters) => void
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
    filters.subject !== null || filters.reduction !== null || filters.cycle !== activeCycle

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
          <ApplicantFilter
            label={t('filter.course')}
            icon={<GraduationCap size={14} strokeWidth={1.75} aria-hidden />}
            value={filters.subject}
            onChange={(subject) => onFilters({ ...filters, subject })}
            options={subjects.map((subject) => ({
              value: subject.key,
              label: subject.title,
              note: subject.kind === 'programme' ? t('card.programme') : undefined,
              count: count({ subject: subject.key }),
            }))}
          />
          <ApplicantFilter
            label={t('filter.reduction')}
            icon={<HandCoins size={14} strokeWidth={1.75} aria-hidden />}
            value={filters.reduction}
            onChange={(reduction) =>
              onFilters({ ...filters, reduction: reduction as ReductionFilter | null })
            }
            options={(['needs', 'full'] as const).map((value) => ({
              value,
              label: t(`filter.${value}`),
              count: count({ reduction: value }),
            }))}
          />
          {/* Applications for programmes alone name no cycle. */}
          {cycles.length ? (
            <ApplicantFilter
              label={t('filter.cycle')}
              icon={<CalendarRange size={14} strokeWidth={1.75} aria-hidden />}
              value={filters.cycle === activeCycle ? null : String(filters.cycle)}
              // A course belongs to one cycle, so a new cycle drops the course filter.
              onChange={(cycle) =>
                onFilters({
                  ...filters,
                  subject: null,
                  cycle: cycle === null ? activeCycle : Number(cycle),
                })
              }
              options={cycles.map((cycle) => ({
                value: String(cycle.id),
                label: cycle.title,
                count: count({ subject: null, cycle: cycle.id }),
              }))}
            />
          ) : null}
          {filtered ? (
            <button
              type="button"
              className={styles.clear}
              onClick={() =>
                onFilters({ ...filters, subject: null, reduction: null, cycle: activeCycle })
              }
            >
              {t('filter.clearAll')}
            </button>
          ) : null}
        </div>
        <div className={styles.group}>
          <SegmentedControl
            label={t('view.label')}
            touchTargets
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
