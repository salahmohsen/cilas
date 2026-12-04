import { useFormatter, useTranslations } from 'next-intl'
import { useEffect, useRef } from 'react'

import {
  FilterToolbar,
  type FilterChip,
  type FilterField,
} from '@/components/arc/filter-toolbar/filter-toolbar'
import { Kbd } from '@/components/arc/kbd/kbd'
import { SearchField } from '@/components/arc/search-field/search-field'
import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import { isModalOpen } from '@/portal/pending/modal-open'

import styles from './applicants.module.css'
import type { Filters, ReductionFilter, Subject } from './model'

export type GroupBy = 'status' | 'course'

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

/** Search, the three filters and the grouping. The cycle always applies; it opens on the active one. */
export function ApplicantsToolbar({
  filters,
  onFilters,
  subjects,
  cycles,
  activeCycle,
  group,
  onGroup,
}: {
  filters: Filters
  onFilters: (next: Filters) => void
  /** The courses and programmes in view, with how many cards each has. */
  subjects: readonly (Subject & { count: number })[]
  cycles: readonly Named[]
  activeCycle: number | null
  group: GroupBy
  onGroup: (next: GroupBy) => void
}): React.JSX.Element {
  const t = useTranslations('Portal.applicants')
  const format = useFormatter()
  const search = useRef<HTMLInputElement>(null)
  useSlashFocus(search)

  const fields: FilterField[] = [
    {
      id: 'course',
      label: t(
        subjects.some((subject) => subject.kind === 'programme')
          ? 'filter.courseOrProgramme'
          : 'filter.course',
      ),
      options: subjects.map((subject) => ({
        value: subject.key,
        // The chips are matched by their words, so a programme says that it is one.
        label:
          subject.kind === 'programme'
            ? `${subject.title} · ${t('card.programme')}`
            : subject.title,
        hint: format.number(subject.count, 'digits'),
      })),
    },
    {
      id: 'reduction',
      label: t('filter.reduction'),
      options: [
        { value: 'needs', label: t('filter.needs') },
        { value: 'full', label: t('filter.full') },
      ],
    },
    // Applications for programmes alone name no cycle.
    ...(cycles.length
      ? [
          {
            id: 'cycle',
            label: t('filter.cycle'),
            options: cycles.map((cycle) => ({ value: String(cycle.id), label: cycle.title })),
          },
        ]
      : []),
  ]
  const chosen: Record<string, string | null> = {
    course: filters.subject,
    reduction: filters.reduction,
    // The active cycle is where the board opens, so it shows no chip to remove.
    cycle: filters.cycle === activeCycle ? null : String(filters.cycle),
  }
  // The chip carries the words; the menu's values carry the identifiers.
  const chips: FilterChip[] = fields.flatMap((field) => {
    const option = field.options.find((o) => typeof o !== 'string' && o.value === chosen[field.id])
    return typeof option === 'object'
      ? [{ id: field.id, label: field.label, value: option.label ?? option.value }]
      : []
  })

  const apply = (id: string, value: string | null) => {
    if (id === 'course') onFilters({ ...filters, subject: value })
    if (id === 'reduction') onFilters({ ...filters, reduction: value as ReductionFilter | null })
    // A course belongs to one cycle, so a new cycle drops the course filter.
    if (id === 'cycle')
      onFilters({ ...filters, subject: null, cycle: value === null ? activeCycle : Number(value) })
  }

  return (
    <div className={styles.toolbar}>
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
      <div className={styles.filters}>
        <FilterToolbar
          label={t('filter.label')}
          filters={chips}
          onRemove={(id) => apply(id, null)}
          onClearAll={() =>
            onFilters({ ...filters, subject: null, reduction: null, cycle: activeCycle })
          }
          text={{
            empty: t('filter.empty'),
            clearAll: t('filter.clearAll'),
            back: t('filter.back'),
            remove: (chip) => t('filter.remove', { chip }),
            added: (chip) => t('filter.added', { chip }),
            removed: (chip) => t('filter.removed', { chip }),
            changed: (field, value) => t('filter.changed', { field, value }),
            cleared: t('filter.cleared'),
          }}
          addFilter={{
            fields,
            label: t('filter.add'),
            onAdd: (chip, field) => {
              const option = field.options.find(
                (o) => typeof o === 'object' && (o.label ?? o.value) === chip.value,
              )
              if (typeof option === 'object') apply(field.id, option.value)
            },
          }}
        />
      </div>
    </div>
  )
}
