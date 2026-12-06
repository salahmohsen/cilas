import type { ListCollection } from './groups'
import {
  ApplicantsLink,
  courseCycleOf,
  courseHeldOf,
  courseTypeOf,
  RowTitle,
  StatusBadges,
  updatedWhen,
  waitingFor,
  type RowIntl,
} from './list-row'
import type { TableColumn, TableColumnKey, TableRow } from './list-table'
import styles from './lists.module.css'
import type { ListRow } from './rows'

type Viewer = 'owner' | 'admin'

/**
 * The columns of a list table. Title and Updated sort (the two orders the
 * server keeps); the rest name a fact the list and grid show in the meta line.
 * An owner's own name is no news to them, so Authors is the admin's only.
 */
export const tableColumnsOf = (
  collection: ListCollection,
  viewer: Viewer,
  { t }: Pick<RowIntl, 't'>,
): TableColumn[] => {
  const column = (
    key: TableColumnKey,
    width: string,
    sortsBy?: TableColumn['sortsBy'],
  ): TableColumn => ({
    key,
    label: t(`lists.table.${key}` as Parameters<typeof t>[0]),
    width,
    sortsBy,
  })
  if (collection === 'courses')
    return [
      column('title', '28%', 'title'),
      column('status', '20%'),
      column('type', '13%'),
      column('cycle', '10%'),
      column('sessions', '10%'),
      column('applicants', '8%'),
      column('updated', '11%', 'updated'),
    ]
  if (viewer === 'admin')
    return [
      column('title', '34%', 'title'),
      column('status', '24%'),
      column('authors', '16%'),
      column('waiting', '12%'),
      column('updated', '14%', 'updated'),
    ]
  return [
    column('title', '50%', 'title'),
    column('status', '32%'),
    column('updated', '18%', 'updated'),
  ]
}

const dash = <span className={styles.none}>–</span>

/** The cells of one row, drawn on the server, for the columns `tableColumnsOf` names. */
export const tableRowOf = (row: ListRow, viewer: Viewer, intl: RowIntl): TableRow => {
  const { t, format, locale } = intl
  const course = row.course
  const cells: Record<TableColumnKey, React.ReactNode> = {
    title: <RowTitle row={row} viewer={viewer} t={t} locale={locale} />,
    status: <StatusBadges row={row} t={t} />,
    authors: row.owners.length > 0 ? format.list(row.owners) : dash,
    waiting: waitingFor(row, intl) ?? dash,
    type: (course && courseTypeOf(course, intl)) ?? dash,
    cycle: (course && courseCycleOf(course, intl)) ?? dash,
    sessions: (course && courseHeldOf(course, intl)) ?? dash,
    applicants: course?.waitingApplicants ? (
      <ApplicantsLink row={row} t={t} locale={locale} />
    ) : (
      dash
    ),
    updated: <time dateTime={row.updatedAt}>{updatedWhen(row, intl)}</time>,
  }
  return { id: row.id, cells }
}
