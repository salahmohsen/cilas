import { cleanup, render, screen } from '@testing-library/react'
import { createRef, useState } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'

import '@/components/arc/foundation.css'

import { emulateMedia } from '../../../../testing/media.test-utils'
import { centerOf, mouse, touch } from '../../../../testing/pointer.test-utils'
import { Board, type BoardHandle } from './board'
import {
  applyBoardMove,
  type BoardItem,
  type BoardMessages,
  type BoardMove,
  type BoardRow,
} from './board-model'

declare global {
  var __UI_SDK_STRICT__: boolean | undefined
}

const COLUMNS = [
  { id: 'todo', title: 'To do' },
  { id: 'doing', title: 'Doing' },
  { id: 'done', title: 'Done' },
]

const ITEMS: BoardItem[] = [
  { id: 'a', column: 'todo', label: 'Alpha' },
  { id: 'b', column: 'todo', label: 'Bravo' },
  { id: 'c', column: 'doing', label: 'Charlie' },
]

const ROWS: BoardRow[] = [
  { id: 'r1', title: 'Group one' },
  { id: 'r2', title: 'Group two' },
]

const LANE_ITEMS: BoardItem[] = [
  { id: 'a', column: 'todo', row: 'r1', label: 'Alpha' },
  { id: 'b', column: 'todo', row: 'r2', label: 'Bravo' },
  { id: 'c', column: 'doing', row: 'r2', label: 'Charlie' },
]

const ARABIC: Partial<BoardMessages> = {
  lift: (message) => `رفعت ${message.item}. ${message.column}`,
  move: (message) => `${message.item}: ${message.column}`,
  drop: (message) => `أسقطت ${message.item}. ${message.column}`,
  cancel: (message) => `ألغيت. ${message.item} في ${message.column}`,
}

const AR_COLUMNS = [
  { id: 'todo', title: 'للعمل' },
  { id: 'doing', title: 'قيد العمل' },
  { id: 'done', title: 'منجز' },
]

function Host({
  initial = ITEMS,
  columns = COLUMNS,
  rows,
  canMove,
  dragDisabled,
  dir,
  messages,
  withMenu,
  withCheck,
  announceToLog = true,
  handle,
  columnEmpty,
}: {
  initial?: BoardItem[]
  columns?: typeof COLUMNS
  rows?: BoardRow[]
  canMove?: (move: BoardMove) => boolean
  dragDisabled?: boolean
  dir?: 'ltr' | 'rtl'
  messages?: Partial<BoardMessages>
  withMenu?: boolean
  withCheck?: boolean
  announceToLog?: boolean
  handle?: React.Ref<BoardHandle>
  columnEmpty?: React.ComponentProps<typeof Board>['columnEmpty']
}) {
  const [items, setItems] = useState(initial)
  const [log, setLog] = useState<string[]>([])
  const note = (line: string) => setLog((lines) => [...lines, line])
  return (
    <div dir={dir} style={{ blockSize: 600, display: 'flex', flexDirection: 'column' }}>
      <Board
        ref={handle}
        columnEmpty={columnEmpty}
        label="Tasks"
        columns={columns}
        rows={rows}
        items={items}
        dir={dir}
        messages={messages}
        dragDisabled={dragDisabled}
        canMove={canMove}
        onRefuse={(move) => note(`refused ${move.item} to ${move.to.column}`)}
        onActivate={(item) => note(`activated ${item.id}`)}
        onAnnounce={announceToLog ? (text) => note(`said ${text}`) : undefined}
        onMove={(move) => {
          setItems((current) => applyBoardMove(current, move))
          note(`moved ${move.item} to ${move.to.column} ${move.to.row ?? ''} at ${move.index}`)
        }}
        renderItem={(item) => (
          <span>
            {item.label}
            {withMenu ? (
              <button type="button" onClick={() => note(`menu ${item.id}`)}>
                Menu {item.label}
              </button>
            ) : null}
            {withCheck ? (
              <>
                <input type="checkbox" id={`check-${item.id}`} />
                <label htmlFor={`check-${item.id}`}>Pick {item.label}</label>
              </>
            ) : null}
          </span>
        )}
      />
      <ol aria-label="log">
        {log.map((line, index) => (
          <li key={`${index}-${line}`}>{line}</li>
        ))}
      </ol>
    </div>
  )
}

const card = (id: string) => document.querySelector<HTMLElement>(`[data-board-item="${id}"]`)!
const trigger = (id: string) =>
  card(id).querySelector<HTMLElement>(':scope > [data-board-trigger]')!
const list = (column: string, row?: string) =>
  document.querySelector<HTMLElement>(
    `[data-board-column="${column}"]${row ? `[data-board-row="${row}"]` : ':not([data-board-row])'}:not([data-slot="board-heading"])`,
  )!
const overlaps = (a: DOMRect, b: DOMRect) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
const where = (id: string) => {
  const owner = card(id).parentElement!
  return {
    column: owner.dataset.boardColumn,
    row: owner.dataset.boardRow,
    index: [...owner.querySelectorAll('[data-board-item]')].indexOf(card(id)),
  }
}
const root = () => screen.getByRole('region', { name: 'Tasks' })
const lines = () =>
  [...screen.getByRole('list', { name: 'log' }).querySelectorAll('li')].map((li) => li.textContent)
const said = () => lines().filter((line) => line?.startsWith('said '))
const logged = (text: RegExp | string) =>
  expect.element(page.getByRole('list', { name: 'log' })).toHaveTextContent(text)
const press = (keys: string) => userEvent.keyboard(keys)

const dragTo = async (from: Element, to: Element) => {
  const start = centerOf(from)
  await mouse.down(start)
  await mouse.move({ x: start.x + 12, y: start.y + 12 })
  await mouse.move(centerOf(to))
  await mouse.move({ x: centerOf(to).x + 2, y: centerOf(to).y + 2 })
}

describe('Board', () => {
  beforeAll(() => {
    globalThis.__UI_SDK_STRICT__ = true
  })
  beforeEach(() => page.viewport(1280, 800))
  afterEach(cleanup)

  it('renders columns with sticky 32px headers and rolling counts', async () => {
    render(<Host />)
    const heading = screen.getByRole('heading', { name: /To do/ })
    expect(getComputedStyle(heading).position).toBe('sticky')
    expect(heading.getBoundingClientRect().height).toBe(32)
    expect(heading).toHaveTextContent('2')
    expect(getComputedStyle(root()).containerType).toBe('inline-size')
  })

  it('gives an empty column with overflowing text a tab stop named after the column', async () => {
    render(<Host columnEmpty={() => <p style={{ minBlockSize: 900 }}>Nothing here</p>} />)
    await expect
      .element(page.getByRole('region', { name: 'Done' }))
      .toHaveAttribute('tabindex', '0')
  })

  it('lifts with Space, moves across columns with the arrows and drops with Space', async () => {
    render(<Host />)
    trigger('a').focus()
    await press(' ')
    expect(trigger('a')).toHaveAttribute('aria-pressed', 'true')
    expect(card('a')).toHaveAttribute('data-lifted', 'true')
    await press('{ArrowRight}')
    expect(where('a').column).toBe('doing')
    expect(trigger('a')).toHaveFocus()
    await press('{ArrowLeft}{ArrowRight}')
    expect(where('a').column).toBe('doing')
    await press(' ')
    expect(trigger('a')).toHaveAttribute('aria-pressed', 'false')
    expect(card('a')).not.toHaveAttribute('data-lifted')
    await logged(/moved a to doing\s+at 0/)
    expect(where('a')).toEqual({ column: 'doing', row: undefined, index: 0 })
    expect(screen.getByRole('heading', { name: /Doing/ })).toHaveTextContent('2')
  })

  it('reorders within a column with Up and Down and drops with Enter', async () => {
    render(<Host />)
    trigger('a').focus()
    await press(' ')
    await press('{ArrowDown}')
    expect(where('a').index).toBe(1)
    await press('{ArrowUp}{ArrowDown}')
    await press('{Enter}')
    await logged(/moved a to todo\s+at 1/)
    expect(where('a')).toEqual({ column: 'todo', row: undefined, index: 1 })
  })

  it('Escape puts the card back in its column and place', async () => {
    render(<Host />)
    trigger('b').focus()
    await press(' ')
    await press('{ArrowUp}{ArrowRight}{ArrowRight}')
    expect(where('b').column).toBe('done')
    await press('{Escape}')
    expect(where('b')).toEqual({ column: 'todo', row: undefined, index: 1 })
    expect(trigger('b')).toHaveAttribute('aria-pressed', 'false')
    expect(lines().some((line) => line?.startsWith('moved'))).toBe(false)
  })

  it('does not capture plain arrow keys outside drag mode, and Enter activates', async () => {
    render(<Host />)
    const prevented: boolean[] = []
    const listen = (event: KeyboardEvent) => prevented.push(event.defaultPrevented)
    window.addEventListener('keydown', listen)
    trigger('a').focus()
    await press('{ArrowRight}{ArrowLeft}{ArrowDown}{ArrowUp}')
    window.removeEventListener('keydown', listen)
    expect(prevented).toEqual([false, false, false, false])
    expect(where('a').column).toBe('todo')
    expect(trigger('a')).toHaveAttribute('aria-pressed', 'false')
    await press('{Enter}')
    await logged('activated a')
  })

  it('announces lift, drop and cancel once and debounces moves, in English', async () => {
    render(<Host />)
    trigger('a').focus()
    await press(' ')
    expect(said()).toEqual(['said Picked up Alpha. To do, position 1 of 2.'])
    await press('{ArrowRight}{ArrowDown}')
    expect(said()).toHaveLength(1)
    await logged('said Alpha: Doing, position 2 of 2.')
    expect(said()).toHaveLength(2)
    await press(' ')
    await logged('said Dropped Alpha. Doing, position 2 of 2.')
    trigger('b').focus()
    await press(' ')
    await press('{Escape}')
    await logged('said Move canceled. Bravo is back in To do.')
    expect(said()).toEqual([
      'said Picked up Alpha. To do, position 1 of 2.',
      'said Alpha: Doing, position 2 of 2.',
      'said Dropped Alpha. Doing, position 2 of 2.',
      'said Picked up Bravo. To do, position 1 of 1.',
      'said Move canceled. Bravo is back in To do.',
    ])
  })

  it('says each step in the shared polite live region when no onAnnounce is given', async () => {
    render(<Host announceToLog={false} />)
    trigger('a').focus()
    await press(' ')
    const polite = () =>
      [...document.querySelectorAll('[aria-live="polite"]')]
        .map((region) => region.textContent)
        .join(' ')
    await expect.poll(polite).toContain('Picked up Alpha')
  })

  it('follows the RTL column order and says Arabic text', async () => {
    render(<Host dir="rtl" columns={AR_COLUMNS} messages={ARABIC} />)
    expect(getComputedStyle(root()).direction).toBe('rtl')
    expect(list('doing').getBoundingClientRect().left).toBeLessThan(
      list('todo').getBoundingClientRect().left,
    )
    trigger('a').focus()
    await press(' ')
    await press('{ArrowLeft}')
    expect(where('a').column).toBe('doing')
    await press('{ArrowLeft}')
    expect(where('a').column).toBe('done')
    await press('{ArrowRight}')
    expect(where('a').column).toBe('doing')
    await logged('said Alpha: قيد العمل')
    await press(' ')
    await logged('said أسقطت Alpha. قيد العمل')
    expect(said()).toEqual([
      'said رفعت Alpha. للعمل',
      'said Alpha: قيد العمل',
      'said أسقطت Alpha. قيد العمل',
    ])
    trigger('b').focus()
    await press(' ')
    await press('{Escape}')
    await logged('said ألغيت. Bravo في للعمل')
  })

  it('never puts a control inside a button', () => {
    render(<Host withMenu />)
    const controls = [...root().querySelectorAll('button, [role="button"]')]
    expect(controls.length).toBeGreaterThan(3)
    for (const control of controls)
      expect(control.parentElement!.closest('button, [role="button"]')).toBeNull()
    expect(trigger('a')).toBeEmptyDOMElement()
    expect(trigger('a')).toHaveAttribute('aria-label', 'Alpha')
    expect(trigger('a')).toHaveAttribute('tabindex', '0')
  })

  it('a click activates the card without a drag', async () => {
    render(<Host />)
    await userEvent.click(card('a'))
    await logged('activated a')
    expect(root()).not.toHaveAttribute('data-dragging')
    expect(where('a').column).toBe('todo')
  })

  it('a pointer drag past the threshold marks the board and target, and moves on drop', async () => {
    render(<Host />)
    await dragTo(card('a'), list('done'))
    expect(root()).toHaveAttribute('data-dragging', 'true')
    expect(card('a')).toHaveAttribute('data-dragging', 'true')
    expect(list('done')).toHaveAttribute('data-target', 'true')
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth)
    await mouse.up(centerOf(list('done')))
    await logged(/moved a to done/)
    expect(where('a').column).toBe('done')
    expect(root()).not.toHaveAttribute('data-dragging')
    expect(lines()).not.toContain('activated a')
  })

  it('a press on a button inside a card never starts a drag', async () => {
    render(<Host withMenu />)
    const button = screen.getByRole('button', { name: 'Menu Alpha' })
    const start = centerOf(button)
    await mouse.down(start)
    await mouse.move({ x: start.x + 40, y: start.y })
    await mouse.move(centerOf(list('done')))
    expect(root()).not.toHaveAttribute('data-dragging')
    await mouse.up(centerOf(list('done')))
    expect(where('a').column).toBe('todo')
    await userEvent.click(button)
    await logged('menu a')
  })

  it('refuses an illegal drop by pointer and by keyboard', async () => {
    render(<Host canMove={(move) => move.to.column !== 'done'} />)
    await dragTo(card('a'), list('done'))
    expect(list('done')).toHaveAttribute('data-invalid-target', 'true')
    expect(list('done')).not.toHaveAttribute('data-target')
    await mouse.up(centerOf(list('done')))
    await logged('refused a to done')
    expect(where('a')).toEqual({ column: 'todo', row: undefined, index: 0 })
    trigger('b').focus()
    await press(' ')
    await press('{ArrowRight}{ArrowRight}')
    expect(list('done')).toHaveAttribute('data-invalid-target', 'true')
    await press(' ')
    await logged('refused b to done')
    expect(where('b')).toEqual({ column: 'todo', row: undefined, index: 1 })
    await logged("said Bravo can't move there. It stays in")
    expect(lines().some((line) => line?.startsWith('moved'))).toBe(false)
  })

  it('a still touch hold then a drag moves a card, while touch-action keeps swipes scrolling', async () => {
    render(<Host />)
    expect(getComputedStyle(card('a')).touchAction).toBe('manipulation')
    const start = centerOf(card('a'))
    await touch.start(start)
    await expect.element(card('a')).toHaveAttribute('data-held', 'true')
    await touch.move({ x: start.x + 12, y: start.y + 12 })
    const target = centerOf(list('doing'))
    await touch.move(target)
    await touch.move({ x: target.x + 2, y: target.y + 2 })
    await expect.element(list('doing')).toHaveAttribute('data-target', 'true')
    await touch.end()
    await logged(/moved a to doing/)
    expect(where('a').column).toBe('doing')
  })

  it('a quick touch swipe never starts a drag', async () => {
    await page.viewport(390, 844)
    render(<Host />)
    const start = centerOf(card('a'))
    await touch.start(start)
    await touch.move({ x: start.x - 40, y: start.y })
    await touch.move({ x: start.x - 120, y: start.y })
    await touch.end()
    expect(card('a')).not.toHaveAttribute('data-held')
    expect(root()).not.toHaveAttribute('data-dragging')
    expect(where('a').column).toBe('todo')
  })

  it('swimlanes pin row titles, scroll as one matrix and move within a row', async () => {
    render(<Host rows={ROWS} initial={LANE_ITEMS} />)
    const title = screen.getByRole('heading', { name: /Group one/ })
    expect(getComputedStyle(title).position).toBe('sticky')
    expect(getComputedStyle(title).insetInlineStart).toBe('14px')
    expect(title).toHaveTextContent('1')
    const scroller = list('todo', 'r1').parentElement!
    expect(getComputedStyle(scroller).overflowY).toBe('auto')
    expect(getComputedStyle(screen.getByRole('heading', { name: /To do/ })).position).toBe('sticky')
    trigger('a').focus()
    await press(' ')
    await press('{ArrowRight}')
    expect(where('a')).toEqual({ column: 'doing', row: 'r1', index: 0 })
    await press(' ')
    await logged(/moved a to doing r1 at 0/)
    await dragTo(card('b'), list('done', 'r2'))
    expect(list('done', 'r2')).toHaveAttribute('data-target', 'true')
    await mouse.up(centerOf(list('done', 'r2')))
    await logged(/moved b to done r2/)
    expect(where('b')).toEqual({ column: 'done', row: 'r2', index: 0 })
  })

  it('stacks swimlane titles and cards without overlap on a short board', async () => {
    const many = ROWS.flatMap((row) =>
      COLUMNS.flatMap((column) =>
        Array.from({ length: 8 }, (_, index) => ({
          id: `${row.id}-${column.id}-${index}`,
          column: column.id,
          row: row.id,
          label: `${row.title} ${column.title} ${index}`,
        })),
      ),
    )
    render(<Host rows={ROWS} initial={many} />)
    const boxes = [
      ...root().querySelectorAll('[data-board-item], [data-board-row]:not([data-board-column])'),
    ].map((el) => el.getBoundingClientRect())
    expect(boxes).toHaveLength(50)
    const hits = boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => overlaps(a, b)))
    expect(hits).toHaveLength(0)
  })

  it('Down from the end of a swimlane cell goes to the next row', async () => {
    render(<Host rows={ROWS} initial={LANE_ITEMS} />)
    trigger('a').focus()
    await press(' ')
    await press('{ArrowDown}')
    expect(where('a')).toEqual({ column: 'todo', row: 'r2', index: 0 })
    await press('{ArrowUp}')
    expect(where('a')).toEqual({ column: 'todo', row: 'r1', index: 0 })
  })

  it('fits a 390px phone with snapped columns and a peek of the next', async () => {
    await page.viewport(390, 844)
    render(<Host />)
    await expect.poll(() => list('todo').getBoundingClientRect().width).toBeGreaterThan(300)
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(390)
    const scroller = screen.getByRole('heading', { name: /To do/ }).parentElement!
    expect(getComputedStyle(scroller).scrollSnapType).toBe('x mandatory')
    expect(getComputedStyle(scroller).overflowX).toBe('auto')
    const column = screen.getByRole('heading', { name: /To do/ }).getBoundingClientRect()
    expect(column.width).toBeCloseTo(338, 0)
    const next = screen.getByRole('heading', { name: /Doing/ }).getBoundingClientRect()
    expect(next.left).toBeLessThan(390)
    expect(390 - next.left).toBeGreaterThanOrEqual(20)
  })

  it('turns off snapping while a drag scrolls a phone board', async () => {
    await page.viewport(390, 844)
    render(<Host />)
    const scroller = screen.getByRole('heading', { name: /To do/ }).parentElement!
    expect(getComputedStyle(scroller).scrollSnapType).toBe('x mandatory')
    const start = centerOf(card('a'))
    await mouse.down(start)
    await mouse.move({ x: start.x + 12, y: start.y + 12 })
    await mouse.move({ x: start.x + 24, y: start.y + 24 })
    await expect.element(root()).toHaveAttribute('data-dragging', 'true')
    expect(getComputedStyle(scroller).scrollSnapType).toBe('none')
    await mouse.up({ x: start.x + 24, y: start.y + 24 })
    await expect.element(root()).not.toHaveAttribute('data-dragging')
    expect(getComputedStyle(scroller).scrollSnapType).toBe('x mandatory')
  })

  it('keeps a two-digit count in reading order and small in RTL', () => {
    const twelve = Array.from({ length: 12 }, (_, index) => ({
      id: `n${index}`,
      column: 'todo',
      label: `Item ${index}`,
    }))
    render(<Host dir="rtl" columns={AR_COLUMNS} initial={twelve} />)
    const heading = screen.getByRole('heading', { name: /للعمل/ })
    const wheels = [...heading.querySelectorAll<HTMLElement>('[aria-hidden="true"] > span')]
    expect(wheels).toHaveLength(2)
    expect(wheels[0]!.getBoundingClientRect().left).toBeLessThan(
      wheels[1]!.getBoundingClientRect().left,
    )
    expect(Number.parseFloat(getComputedStyle(wheels[0]!).fontSize)).toBeLessThanOrEqual(16)
  })

  it('balances columns across a wide board, each scrolling on its own', async () => {
    const many = Array.from({ length: 30 }, (_, index) => ({
      id: `x${index}`,
      column: 'todo',
      label: `Item ${index}`,
    }))
    render(<Host initial={many} />)
    const widths = COLUMNS.map(
      (column) =>
        screen.getByRole('heading', { name: new RegExp(column.title) }).getBoundingClientRect()
          .width,
    )
    expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(1)
    const scroller = screen.getByRole('heading', { name: /To do/ }).parentElement!
    expect(getComputedStyle(scroller).overflowY).toBe('hidden')
    const viewport = list('todo').parentElement!
    expect(getComputedStyle(viewport).overflowY).toBe('auto')
    expect(viewport.scrollHeight).toBeGreaterThan(viewport.clientHeight)
    viewport.scrollTop = 200
    await expect.poll(() => viewport.style.getPropertyValue('--fade-top')).not.toBe('0px')
  })

  it('dragDisabled turns off lifting and pointer drags', async () => {
    render(<Host dragDisabled />)
    expect(trigger('a')).not.toHaveAttribute('aria-pressed')
    expect(card('a')).not.toHaveAttribute('data-draggable')
    trigger('a').focus()
    await press(' ')
    expect(card('a')).not.toHaveAttribute('data-lifted')
    await dragTo(card('a'), list('done'))
    expect(root()).not.toHaveAttribute('data-dragging')
    await mouse.up(centerOf(list('done')))
    expect(where('a').column).toBe('todo')
  })

  it('ticks a checkbox from its label without opening the card', async () => {
    render(<Host withCheck />)
    await userEvent.click(screen.getByText('Pick Alpha'))
    expect(screen.getByRole('checkbox', { name: 'Pick Alpha' })).toBeChecked()
    expect(lines()).not.toContain('activated a')
  })

  it('focuses cards and column headings through its handle', () => {
    const handle = createRef<BoardHandle>()
    render(<Host handle={handle} />)
    expect(handle.current!.focusItem('c')).toBe(true)
    expect(trigger('c')).toHaveFocus()
    expect(handle.current!.focusColumn('done')).toBe(true)
    expect(screen.getByRole('heading', { name: /Done/ })).toHaveFocus()
    expect(handle.current!.focusItem('missing')).toBe(false)
  })

  it.each([
    ['no-preference', true],
    ['reduce', false],
  ] as const)('glides a card that moves after glide(), motion %s', async (motion, glides) => {
    await emulateMedia({ 'prefers-reduced-motion': motion })
    const handle = createRef<BoardHandle>()
    const board = (items: BoardItem[]) => (
      <Board
        ref={handle}
        label="Tasks"
        columns={COLUMNS}
        items={items}
        onMove={() => {}}
        renderItem={(item) => <span>{item.label}</span>}
      />
    )
    const { rerender } = render(board(ITEMS))
    const bravo = document.querySelector<HTMLElement>('[data-board-item="b"]')!
    const before = bravo.getBoundingClientRect().top
    handle.current!.glide()
    rerender(board(ITEMS.filter((item) => item.id !== 'a')))
    const after = () => bravo.getBoundingClientRect().top
    if (glides) {
      await new Promise(requestAnimationFrame)
      await new Promise(requestAnimationFrame)
      expect(bravo.style.transform).toContain('translate')
      await expect.poll(() => bravo.style.transform, { timeout: 3000 }).toBe('none')
    } else {
      expect(bravo.style.transform).toBe('')
    }
    expect(after()).toBeLessThan(before)
  })

  it('drops transitions under reduced motion', async () => {
    await emulateMedia({ 'prefers-reduced-motion': 'reduce' })
    render(<Host />)
    expect(getComputedStyle(card('a')).transitionDuration).toBe('0s')
    await emulateMedia({ 'prefers-reduced-motion': 'no-preference' })
    expect(getComputedStyle(card('a')).transitionDuration).not.toBe('0s')
  })
})

const WINDOW_SHOWN_COLUMN = [
  [390, 1, 338],
  [640, 2, 264],
  [768, 2, 264],
  [1024, 3, 320],
  [1280, 3, 320],
  [1536, 3, 320],
] as const

describe('board: widths', () => {
  it.each(WINDOW_SHOWN_COLUMN)(
    'at %ipx shows %i whole columns of %ipx, side by side, never stacked',
    async (window, shown, width) => {
      await page.viewport(window, 800)
      render(<Host />)
      const headings = [...document.querySelectorAll<HTMLElement>('h2[data-board-column]')]
      const scroller = headings[0]!.parentElement!.getBoundingClientRect()
      const boxes = headings.map((heading) => heading.getBoundingClientRect())
      const whole = boxes.filter(
        (b) => b.left >= scroller.left - 1 && b.right <= scroller.right + 1,
      )
      expect(whole).toHaveLength(shown)
      expect(boxes[0]!.width).toBeCloseTo(width, 0)
      expect(new Set(boxes.map((b) => Math.round(b.top))).size).toBe(1)
    },
  )
  it('keeps 264px columns when a sidebar narrows the board of a wide window', async () => {
    await page.viewport(900, 800)
    render(
      <div style={{ inlineSize: 536 }}>
        <Host />
      </div>,
    )
    const headings = [...document.querySelectorAll<HTMLElement>('h2[data-board-column]')]
    expect(headings[0]!.getBoundingClientRect().width).toBeCloseTo(264, 0)
    expect(getComputedStyle(headings[0]!.parentElement!).scrollSnapType).toBe('none')
  })
})
