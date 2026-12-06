'use client'

import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'

import {
  SortableDataTable,
  type DataColumn,
  type SortLabels,
} from '@/components/arc/sortable-data-table/sortable-data-table'

import type { ListSort, ListSortKey } from './list-params'
import { useListMotion } from './list-motion'
import styles from './lists.module.css'

/** Every column a list table can have; `tableColumnsOf` picks some, and each row has a cell for each. */
export type TableColumnKey =
  | 'title'
  | 'status'
  | 'authors'
  | 'waiting'
  | 'type'
  | 'cycle'
  | 'sessions'
  | 'applicants'
  | 'updated'

/** A column of a list table: its words, its share of the width, and the order it sorts by when it sorts. */
export type TableColumn = {
  key: TableColumnKey
  label: string
  sortsBy?: ListSortKey
  /** A share of the table, so every group's table lines up with the others. */
  width: string
}

/** A row of a list table: each cell already drawn on the server, by column key. */
export type TableRow = { id: number; cells: Partial<Record<TableColumnKey, ReactNode>> }

/**
 * One group of a list as Arc's data table. The server orders the rows (`sort`
 * is in the address), so the table shows that order and a header press asks
 * the server for the new one: each sortable column gets its two addresses.
 * The title cell holds the row's title link, so a plain click or Enter opens
 * the side panel as in the list; a click elsewhere on the row does the same.
 */
export function ListTable({
  caption,
  columns,
  rows,
  sort,
  sortHrefs,
}: {
  caption: string
  columns: readonly TableColumn[]
  rows: readonly TableRow[]
  sort: ListSort
  /** The address of each order a sortable column can ask for, by column key and direction. */
  sortHrefs: Readonly<Record<string, Record<ListSort['direction'], string>>>
}): React.JSX.Element {
  const t = useTranslations('Portal.lists.table')
  const { go } = useListMotion()
  const labels: SortLabels = {
    sortBy: (column, current) =>
      current ? t('sortByCurrent', { column, direction: current }) : t('sortBy', { column }),
    sorted: (column, direction) => t('sorted', { column, direction }),
  }
  const sorted = columns.find((column) => column.sortsBy === sort.key)
  const data: DataColumn<TableRow>[] = columns.map((column) => ({
    key: column.key,
    label: column.label,
    sortable: column.sortsBy !== undefined,
    width: column.width,
    firstDirection: column.sortsBy === 'updated' ? 'desc' : 'asc',
    render: (_, row) => row.cells[column.key],
  }))
  return (
    // A click on a row, outside its links, presses the row's title link, which opens the side panel. Keyboard users reach the same link with Tab.
    <div
      className={styles.table}
      onClick={(event) => {
        const target = event.target as Element
        const plain =
          event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
        if (!plain || target.closest('a, button, input') || window.getSelection()?.toString())
          return
        target.closest('tr')?.querySelector<HTMLAnchorElement>('a[data-open-id]')?.click()
      }}
    >
      <SortableDataTable<TableRow>
        caption={caption}
        columns={data}
        rows={[...rows]}
        rowKey={(row) => String(row.id)}
        sort={sorted ? { key: sorted.key, direction: sort.direction } : undefined}
        labels={labels}
        onSortChange={(next) => {
          const href = sortHrefs[next.key]?.[next.direction]
          if (href) go(href, { owns: ['sort'] })
        }}
      />
    </div>
  )
}
