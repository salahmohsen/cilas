'use client'

import { announce } from '@ui-sdk/core'
import { createParts, usePart, usePrimitive } from '@ui-sdk/react/primitive'
import { animate } from 'motion/react'
import {
  Fragment,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  type ReactNode,
  type Ref,
} from 'react'

import { AnimatedCounter } from '@/components/arc/animated-counter/animated-counter'
import { ScrollArea } from '@/components/arc/scroll-area/scroll-area'

import {
  boardCells,
  englishBoardMessages,
  type BoardAnnouncement,
  type BoardColumn,
  type BoardItem,
  type BoardMessages,
  type BoardMove,
  type BoardRow,
} from './board-model'
import { board, type BoardMessage } from './board-primitive'
import styles from './board.module.css'

export type BoardHandle = {
  focusItem(id: string, options?: FocusOptions): boolean
  focusColumn(id: string, options?: FocusOptions): boolean
  /**
   * Call before a change of `items` that is not a move, such as a filter pick: cards that
   * stay glide from where they are now. Does nothing under reduced motion.
   */
  glide(): void
}

export type BoardProps<Item extends BoardItem> = {
  ref?: Ref<BoardHandle>
  label: string
  columns: readonly BoardColumn[]
  rows?: readonly BoardRow[]
  items: readonly Item[]
  renderItem: (item: Item) => ReactNode
  onMove: (move: BoardMove) => void
  canMove?: (move: BoardMove) => boolean
  onRefuse?: (move: BoardMove) => void
  onActivate?: (item: Item) => void
  dragDisabled?: boolean
  dir?: 'ltr' | 'rtl'
  /** The digits of the counts. */
  numberingSystem?: 'latn' | 'arab'
  messages?: Partial<BoardMessages>
  onAnnounce?: (text: string) => void
  instructions?: string
  columnHeaderEnd?: (column: BoardColumn) => ReactNode
  columnEmpty?: (column: BoardColumn, row?: BoardRow) => ReactNode
}

const MOVE_DEBOUNCE_MS = 450

/** Settles in about 0.6s with no overshoot, all cards together. */
const GLIDE = { type: 'spring', stiffness: 300, damping: 35 } as const

const cardsOf = (root: HTMLElement | null) =>
  [...(root?.querySelectorAll<HTMLElement>('[data-board-item]') ?? [])].map(
    (el) => [el.dataset.boardItem!, el] as const,
  )

const parts = createParts(board, {
  heading: 'h2',
  lane: 'div',
  list: 'div',
  card: 'div',
  trigger: 'div',
})

export function Board<Item extends BoardItem>({
  ref,
  label,
  columns,
  rows,
  items,
  renderItem,
  onMove,
  canMove,
  onRefuse,
  onActivate,
  dragDisabled = false,
  dir,
  numberingSystem,
  messages,
  onAnnounce,
  instructions = 'Press Space to pick up. Use the arrow keys to move, Space to drop, Escape to cancel.',
  columnHeaderEnd,
  columnEmpty,
}: BoardProps<Item>): React.JSX.Element {
  const root = useRef<HTMLElement>(null)
  const instructionsId = useId()
  const glideFrom = useRef<Map<string, DOMRect> | null>(null)
  const cells = useMemo(() => boardCells(columns, rows), [columns, rows])
  const lists = useMemo(() => cells.lists(items), [cells, items])
  const columnIds = useMemo(() => columns.map((column) => column.id), [columns])
  const rowIds = useMemo(() => rows?.map((row) => row.id), [rows])
  const byId = useMemo(() => new Map(items.map((item) => [item.id, item])), [items])
  const say = useAnnouncer(onAnnounce)

  const announcement = (message: BoardMessage): BoardAnnouncement => {
    const place = cells.place.get(message.list)
    return {
      item: message.label,
      column: columns.find((column) => column.id === place?.column)?.title ?? message.list,
      row: rows?.find((row) => row.id === place?.row)?.title,
      position: message.position,
      total: message.total,
    }
  }

  const handle = usePrimitive(board, {
    lists,
    cells,
    columns: columnIds,
    rows: rowIds,
    dragDisabled,
    canMove,
    onRefuse,
    onListsChange: (_value, details) => onMove(details.move as BoardMove),
    onActivate: (id) => {
      const item = byId.get(id)
      if (item) onActivate?.(item)
    },
    itemLabel: (id) => byId.get(id)?.label,
    onMessage: (message) => {
      const text = { ...englishBoardMessages, ...messages }
      const type = message.refused ? 'refuse' : message.type === 'grab' ? 'lift' : message.type
      say(text[type](announcement(message)), type === 'move')
    },
  })

  useImperativeHandle(ref, () => {
    const focus = (selector: string, options?: FocusOptions) => {
      const el = root.current?.querySelector<HTMLElement>(selector)
      el?.focus(options)
      return !!el
    }
    return {
      focusItem: (id, options) =>
        focus(`[data-board-item="${CSS.escape(id)}"] > [data-board-trigger]`, options),
      focusColumn: (id, options) =>
        focus(`[data-board-column="${CSS.escape(id)}"][data-slot="board-heading"]`, options),
      glide: () => {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
        glideFrom.current = new Map(
          cardsOf(root.current).map(([id, el]) => [id, el.getBoundingClientRect()]),
        )
      },
    }
  }, [])

  useLayoutEffect(() => {
    const from = glideFrom.current
    if (!from) return
    glideFrom.current = null
    for (const [id, el] of cardsOf(root.current)) {
      const was = from.get(id)
      if (!was) continue
      const now = el.getBoundingClientRect()
      const x = was.x - now.x
      const y = was.y - now.y
      if (x || y) animate(el, { x: [x, 0], y: [y, 0] }, GLIDE)
    }
  })

  const list = (column: BoardColumn, row?: BoardRow) => (
    <parts.List
      key={cells.keyOf({ column: column.id, row: row?.id })}
      value={cells.keyOf({ column: column.id, row: row?.id })}
      className={styles.list}
      aria-label={row ? `${row.title}, ${column.title}` : column.title}
      data-board-column={column.id}
      data-board-row={row?.id}
    >
      {({ ids }) =>
        ids.length === 0
          ? columnEmpty?.(column, row)
          : ids.map((id) => {
              const item = byId.get(id)
              return (
                <parts.Card key={id} value={id} className={styles.card} data-board-item={id}>
                  <parts.Trigger
                    value={id}
                    className={styles.trigger}
                    data-board-trigger
                    aria-label={item?.label ?? id}
                    aria-describedby={dragDisabled ? undefined : instructionsId}
                  />
                  {item ? renderItem(item) : null}
                </parts.Card>
              )
            })
      }
    </parts.List>
  )

  const content = (
    <>
      <div
        className={styles.scroller}
        data-mode={rows ? 'lanes' : 'flat'}
        style={{ '--board-columns': columns.length } as React.CSSProperties}
      >
        {columns.map((column) => (
          <parts.Heading
            key={column.id}
            value={column.id}
            className={styles.heading}
            data-board-column={column.id}
            tabIndex={-1}
          >
            {({ count }) => (
              <>
                {column.icon ? <span className={styles.icon}>{column.icon}</span> : null}
                <span className={styles.title}>{column.title}</span>
                <span className={styles.count}>
                  <AnimatedCounter value={count} size="inherit" numberingSystem={numberingSystem} />
                </span>
                {columnHeaderEnd ? (
                  <span className={styles.end}>{columnHeaderEnd(column)}</span>
                ) : null}
              </>
            )}
          </parts.Heading>
        ))}
        {rows
          ? rows.map((row) => (
              <Fragment key={row.id}>
                <parts.Lane value={row.id} className={styles.lane} data-board-row={row.id}>
                  {({ count }) => (
                    <h3 className={styles.laneTitle}>
                      <span className={styles.title}>{row.title}</span>
                      <span className={styles.count}>
                        <AnimatedCounter
                          value={count}
                          size="inherit"
                          numberingSystem={numberingSystem}
                        />
                      </span>
                    </h3>
                  )}
                </parts.Lane>
                {columns.map((column) => list(column, row))}
              </Fragment>
            ))
          : columns.map((column) => (
              <ScrollArea
                key={column.id}
                className={styles.column}
                viewportClassName={styles.columnViewport}
                viewportTabIndex={-1}
                scrollLabel={column.title}
                fade={24}
              >
                {list(column)}
              </ScrollArea>
            ))}
      </div>
      <p id={instructionsId} className={styles.srOnly}>
        {instructions}
      </p>
    </>
  )

  return usePart(
    handle,
    'root',
    {},
    {
      ref: root,
      className: styles.board,
      dir,
      'aria-label': label,
      'aria-roledescription': 'board',
      children: content,
    },
    'section',
  )!
}

/** Says each step once, and a run of moves once, after the keys settle. */
function useAnnouncer(onAnnounce: ((text: string) => void) | undefined) {
  const pending = useRef<number | undefined>(undefined)
  const target = useRef(onAnnounce)
  useEffect(() => {
    target.current = onAnnounce
  })
  useEffect(() => () => window.clearTimeout(pending.current), [])
  return (text: string, debounce: boolean) => {
    window.clearTimeout(pending.current)
    const send = () => (target.current ? target.current(text) : announce(text))
    if (debounce) pending.current = window.setTimeout(send, MOVE_DEBOUNCE_MS)
    else send()
  }
}
