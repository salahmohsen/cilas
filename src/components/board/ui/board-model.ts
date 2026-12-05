import type { ReactNode } from 'react'

export type BoardColumn = {
  id: string
  title: string
  icon?: ReactNode
}

export type BoardRow = {
  id: string
  title: string
}

export type BoardItem = {
  id: string
  column: string
  row?: string
  label: string
}

export type BoardPlace = { column: string; row?: string }

export type BoardMove = {
  item: string
  from: BoardPlace
  to: BoardPlace
  index: number
  reason: 'pointer' | 'keyboard' | 'code'
}

export type BoardAnnouncement = {
  item: string
  column: string
  row?: string
  position: number
  total: number
}

export type BoardMessages = {
  lift: (message: BoardAnnouncement) => string
  move: (message: BoardAnnouncement) => string
  drop: (message: BoardAnnouncement) => string
  cancel: (message: BoardAnnouncement) => string
  refuse: (message: BoardAnnouncement) => string
}

const where = ({ column, row, position, total }: BoardAnnouncement) =>
  `${row ? `${row}, ` : ''}${column}, position ${position} of ${total}`

export const englishBoardMessages: BoardMessages = {
  lift: (message) => `Picked up ${message.item}. ${where(message)}.`,
  move: (message) => `${message.item}: ${where(message)}.`,
  drop: (message) => `Dropped ${message.item}. ${where(message)}.`,
  cancel: (message) => `Move canceled. ${message.item} is back in ${message.column}.`,
  refuse: (message) => `${message.item} can't move there. It stays in ${message.column}.`,
}

export type BoardCells = {
  keys: readonly string[]
  place: ReadonlyMap<string, Required<Pick<BoardPlace, 'column'>> & BoardPlace>
  keyOf: (place: BoardPlace) => string
  lists: (items: readonly BoardItem[]) => Record<string, string[]>
}

const SEPARATOR = '\u001f'

/** One drop list per column, or per row and column when the board has swimlanes. */
export function boardCells(
  columns: readonly BoardColumn[],
  rows: readonly BoardRow[] | undefined,
): BoardCells {
  const keyOf = ({ column, row }: BoardPlace) =>
    rows ? `${row ?? ''}${SEPARATOR}${column}` : column
  const place = new Map<string, BoardPlace>()
  for (const row of rows ?? [undefined])
    for (const column of columns)
      place.set(keyOf({ column: column.id, row: row?.id }), { column: column.id, row: row?.id })
  const keys = [...place.keys()]
  return {
    keys,
    place,
    keyOf,
    lists: (items) => {
      const lists: Record<string, string[]> = Object.fromEntries(keys.map((key) => [key, []]))
      for (const item of items) lists[keyOf(item)]?.push(item.id)
      return lists
    },
  }
}

/** Returns `items` with the moved one placed at `move.index` among the items of its new place. */
export function applyBoardMove<Item extends BoardItem>(
  items: readonly Item[],
  move: BoardMove,
): Item[] {
  const moved = items.find((item) => item.id === move.item)
  if (!moved) return [...items]
  // A move on a board without swimlanes names no row: a cell is then the whole column.
  const next = { ...moved, column: move.to.column, row: move.to.row ?? moved.row }
  const rest = items.filter((item) => item.id !== move.item)
  const sameCell = (item: Item) =>
    item.column === move.to.column && (move.to.row === undefined || item.row === move.to.row)
  const cell = rest.filter(sameCell)
  const before = cell[move.index]
  const at = before
    ? rest.indexOf(before)
    : cell.length
      ? rest.indexOf(cell[cell.length - 1]!) + 1
      : rest.length
  return [...rest.slice(0, at), next, ...rest.slice(at)]
}
