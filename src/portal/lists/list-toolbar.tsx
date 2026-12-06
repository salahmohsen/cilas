import { CalendarRange, Eye, Shapes } from 'lucide-react'

import { COURSE_TYPE_OPTIONS, courseTypeKey } from '@/fields/course-type'
import type { Locale } from '@/i18n/routing'
import { localDigits } from '@/lib/digits'
import type { Season } from '@/lib/cycle'

import type { ListCollection } from './groups'
import type { ListFilterField } from './list-filters'
import {
  FILTER_FIELDS,
  TIERS,
  type FilterField,
  type ListFilters,
  type ListSort,
} from './list-params'
import type { PortalTranslator, StudyFiltersTranslator } from './list-row'

/** The message key of an order in the sort menu (`lists.sort.<key>`). */
export const sortLabelOf = ({ key, direction }: ListSort) =>
  key === 'suggested'
    ? 'suggested'
    : key === 'updated'
      ? direction === 'desc'
        ? 'newest'
        : 'oldest'
      : direction === 'asc'
        ? 'titleAsc'
        : 'titleDesc'

const ICONS: Record<FilterField, React.ReactNode> = {
  tier: <Eye size={16} strokeWidth={1.75} aria-hidden />,
  type: <Shapes size={16} strokeWidth={1.75} aria-hidden />,
  cycle: <CalendarRange size={16} strokeWidth={1.75} aria-hidden />,
}

type Cycles = () => Promise<{
  docs: { id: number; season?: Season | null; start_year?: number | null }[]
}>

/**
 * The filter buttons a list shows (`FILTER_FIELDS`), with their values in the
 * reader's language and the ones the address holds. An article list filters by
 * tier; a course list by type and by cycle, newest first, which it reads only
 * when it shows that filter.
 */
export const filterFieldsOf = async (
  collection: ListCollection,
  filters: ListFilters,
  { t, tStudy, locale }: { t: PortalTranslator; tStudy: StudyFiltersTranslator; locale: Locale },
  cycles: Cycles,
): Promise<ListFilterField[]> =>
  Promise.all(
    FILTER_FIELDS[collection].map(async (field): Promise<ListFilterField> => {
      const options =
        field === 'tier'
          ? TIERS.map((tier) => ({ value: tier, label: t(`lists.tier.${tier}`) }))
          : field === 'type'
            ? COURSE_TYPE_OPTIONS.map(({ value }) => ({
                value,
                label: tStudy(courseTypeKey(value)),
              }))
            : (await cycles()).docs.map((cycle) => ({
                value: String(cycle.id),
                label: [
                  cycle.season && tStudy(`seasons.${cycle.season}`),
                  cycle.start_year != null && localDigits(cycle.start_year, locale),
                ]
                  .filter(Boolean)
                  .join(' '),
              }))
      return {
        id: field,
        label: t(`lists.filter.${field}`),
        icon: ICONS[field],
        options,
        values: filters[field].map(String),
      }
    }),
  )
