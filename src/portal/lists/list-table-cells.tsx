import type { ListCollection } from './groups'
import {
  ApplicantsLink,
  courseCycleOf,
  courseHeldOf,
  courseTypeOf,
  RowCover,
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
 * The columns of a list table. Title and Updated sort; the title cell holds a
 * thumbnail and a second line (a course's type, an article's authors for an
 * admin, else its tier), as Product listing's name cell holds a SKU.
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
      column('title', '34%', 'title'),
      column('status', '22%'),
      column('cycle', '11%'),
      column('sessions', '13%'),
      column('applicants', '9%'),
      column('updated', '11%', 'updated'),
    ]
  if (viewer === 'admin')
    return [
      column('title', '44%', 'title'),
      column('status', '26%'),
      column('waiting', '14%'),
      column('updated', '16%', 'updated'),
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
  // The line under the title, as under a product's name: a course's type, the authors for an admin, else the tier.
  const sub = course
    ? courseTypeOf(course, intl)
    : viewer === 'admin' && row.owners.length > 0
      ? format.list(row.owners)
      : row.tier && t(`lists.tier.${row.tier}`)
  const cells: Record<TableColumnKey, React.ReactNode> = {
    title: (
      <span className={styles.tableTitle}>
        <span className={styles.thumb} data-slot>
          <RowCover row={row} sizes="36px" />
        </span>
        <span className={styles.tableName}>
          <RowTitle row={row} viewer={viewer} t={t} locale={locale} />
          {sub && <span className={styles.tableSub}>{sub}</span>}
        </span>
      </span>
    ),
    status: <StatusBadges row={row} t={t} />,
    waiting: waitingFor(row, intl) ?? dash,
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
