import {
  createChange,
  createTransfer,
  definePrimitive,
  isRTL,
  keepFocus,
  type ChangeDetails,
  type TransferDraft,
  type TransferLists,
  type TransferMessage,
  type TransferReason,
} from '@ui-sdk/core'

import type { BoardCells, BoardMove, BoardPlace } from './board-model'

export type BoardMessage = TransferMessage & { refused: boolean }

type MoveDetails = ChangeDetails<TransferReason> & { move: BoardMove }

export type BoardOptions = {
  lists: TransferLists
  onListsChange?: (value: TransferLists, details: MoveDetails) => void
  cells: BoardCells
  columns: readonly string[]
  rows?: readonly string[]
  dragDisabled?: boolean
  canMove?: (move: BoardMove) => boolean
  onRefuse?: (move: BoardMove) => void
  onMessage?: (message: BoardMessage) => void
  onActivate?: (key: string) => void
  itemLabel?: (key: string) => string | undefined
}

type BoardState = { lists: TransferLists; moving: TransferDraft | null }

const REASONS = { drag: 'pointer', 'move-key': 'keyboard', imperative: 'code' } as const

const HOLD_MS = 400
const HOLD_SLOP = 8

const listOf = (lists: TransferLists, key: string) =>
  Object.keys(lists).find((list) => lists[list]!.includes(key))

export const board = definePrimitive({
  name: 'board',
  options: {
    lists: 'value',
    onListsChange: 'callback',
    cells: 'value',
    columns: 'value',
    rows: 'value',
    dragDisabled: 'boolean',
    canMove: 'action',
    onRefuse: 'callback',
    onMessage: 'callback',
    onActivate: 'callback',
    itemLabel: 'action',
  },
  controlled: ['lists'],
  state: (options: BoardOptions): BoardState => ({ lists: options.lists, moving: null }),
  sync: (options) => ({ lists: options.lists }),
  api: (context) => {
    const options = () => context.options() as BoardOptions
    const change = createChange(context)
    let refused = false

    const moveOf = (
      key: string,
      from: string,
      to: string,
      index: number,
      reason: TransferReason,
    ): BoardMove => {
      const { place } = options().cells
      return {
        item: key,
        from: place.get(from)!,
        to: place.get(to)!,
        index,
        reason: REASONS[reason],
      }
    }

    const allowed = (move: BoardMove) => options().canMove?.(move) ?? true

    /**
     * The transfer puts focus back on the card it moves, but the card is a container:
     * its trigger takes focus. A card that changes list remounts, so focus goes to the new trigger.
     */
    const keepTriggerFocus = (key: string) => {
      const trigger = context.element('trigger', key)
      if (trigger && trigger === trigger.ownerDocument.activeElement)
        keepFocus(() => context.element('trigger', key))
    }

    const holds = new Set<() => void>()
    context.onDestroy(() => {
      for (const stop of holds) stop()
    })
    /** A touch drag starts only after a still hold, so a swipe stays a scroll. */
    const hold = (key: string, down: PointerEvent, start: () => void) => {
      const card = context.element('card', key)
      if (card) holdThenDrag(card, down, start, holds)
    }

    const transfer = createTransfer(context, {
      key: 'lists',
      draft: 'moving',
      order: () => options().cells.keys as string[],
      disabled: () => !!options().dragDisabled,
      label: (key) => options().itemLabel?.(key),
      createAutoScroll: { edge: 48, speed: 14 },
      set: (value, details) => {
        const move = moveOf(details.key, details.from, details.to, details.index, details.reason)
        if (!allowed(move)) {
          refused = true
          options().onRefuse?.(move)
          return false
        }
        return change('lists', value, { ...details, move })
      },
      message: (message) => {
        keepTriggerFocus(message.key)
        const ends = message.type === 'drop' || message.type === 'cancel'
        options().onMessage?.({ ...message, refused: ends && refused })
        if (ends) refused = false
        return ''
      },
    })

    /** The list the moving item shows in now. */
    const target = (state: BoardState) =>
      state.moving ? listOf(state.moving.lists, state.moving.key) : undefined

    const targetAllowed = (state: BoardState) => {
      const moving = state.moving
      const to = target(state)
      if (!moving || !to) return true
      return allowed(
        moveOf(
          moving.key,
          moving.from,
          to,
          moving.lists[to]!.indexOf(moving.key),
          moving.pointer ? 'drag' : 'move-key',
        ),
      )
    }

    /** Left and Right go along the columns of the card's own row; Up and Down leave a cell's ends for the next row. */
    const step = (event: KeyboardEvent, key: string, el: HTMLElement) => {
      const moving = context.store.get().moving
      if (!moving) return false
      const { cells, columns, rows } = options()
      const list = listOf(moving.lists, key)!
      const place = cells.place.get(list)!
      const index = moving.lists[list]!.indexOf(key)
      const length = (cell: string) => moving.lists[cell]!.filter((entry) => entry !== key).length
      const go = (to: BoardMoveTarget | null) => {
        event.preventDefault()
        if (to) transfer.moveTo(to.list, to.index)
        return true
      }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        const forward = (event.key === 'ArrowRight') !== isRTL(el)
        const column = columns[columns.indexOf(place.column) + (forward ? 1 : -1)]
        if (!column) return go(null)
        const cell = cells.keyOf({ column, row: place.row })
        return go({ list: cell, index: Math.min(index, length(cell)) })
      }
      if (!rows || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return false
      const up = event.key === 'ArrowUp'
      if (up ? index > 0 : index < moving.lists[list]!.length - 1) return false
      const row = rows[rows.indexOf(place.row!) + (up ? -1 : 1)]
      if (!row) return go(null)
      const cell = cells.keyOf({ column: place.column, row })
      return go({ list: cell, index: up ? length(cell) : 0 })
    }

    return { transfer, step, target, targetAllowed, options, hold }
  },
  slots: (slot) => ({
    root: slot({
      attrs: (state) => ({ 'data-dragging': state.moving?.pointer ? 'true' : undefined }),
    }),
    heading: slot<{ value: string }, { count: number }>({
      props: { value: 'string' },
      state: (state, { api, key }) => ({
        count: count(
          api.options().cells,
          api.transfer.lists(state),
          (place) => place.column === key,
        ),
      }),
    }),
    lane: slot<{ value: string }, { count: number }>({
      props: { value: 'string' },
      state: (state, { api, key }) => ({
        count: count(api.options().cells, api.transfer.lists(state), (place) => place.row === key),
      }),
    }),
    list: slot<{ value: string }, { ids: readonly string[] }>({
      props: { value: 'string' },
      state: (state, { api, key }) => ({ ids: api.transfer.lists(state)[key] ?? [] }),
      attrs: (state, { api, key }) => {
        const here = api.target(state) === key
        return {
          'data-target': here && api.targetAllowed(state) ? 'true' : undefined,
          'data-invalid-target': here && !api.targetAllowed(state) ? 'true' : undefined,
        }
      },
      bind: (el, { api, key }) => api.transfer.bindList(el, key),
    }),
    card: slot<{ value: string }>({
      props: { value: 'string' },
      attrs: (state, { api, key }) => {
        const disabled = !!api.options().dragDisabled
        const moving = api.transfer.moving(state, key)
        const dragging = api.transfer.dragging(state, key)
        return {
          'data-lifted': moving && !dragging ? 'true' : undefined,
          'data-dragging': dragging ? 'true' : undefined,
          'data-draggable': disabled ? undefined : 'true',
        }
      },
      on: {
        // A mouse press captures the pointer on the card, so its click lands here, not on the trigger.
        click: (event, { api, key, el, store }) => {
          if (event.target === el && !store.get().moving) api.options().onActivate?.(key)
        },
      },
      bind: (el, { api, key }) => api.transfer.bindItem(el, key),
    }),
    trigger: slot<{ value: string }>({
      props: { value: 'string' },
      role: 'button',
      focus: 'tab-stop',
      attrs: (state, { api, key }) => {
        const disabled = !!api.options().dragDisabled
        const moving = api.transfer.moving(state, key)
        const dragging = api.transfer.dragging(state, key)
        return {
          tabindex: '0',
          'aria-pressed': disabled ? undefined : String(moving && !dragging),
        }
      },
      press: ({ api, key, store }) => {
        if (!store.get().moving) api.options().onActivate?.(key)
      },
      keys: [
        'Enter',
        ' ',
        'ArrowLeft',
        'ArrowRight',
        'ArrowUp',
        'ArrowDown',
        'Home',
        'End',
        'Escape',
      ],
      on: {
        keydown: (event, { api, key, el, store }) => {
          if (event.target !== el) return
          const moving = store.get().moving
          if (!moving) {
            if (event.key === ' ' && !api.options().dragDisabled) api.transfer.keydown(event, key)
            else if (event.key === 'Enter') {
              event.preventDefault()
              api.options().onActivate?.(key)
            }
            return
          }
          if (moving.key !== key || moving.pointer) return
          if (api.step(event, key, el!)) return
          api.transfer.keydown(event, key)
        },
        pointerdown: (event, { api, key }) => {
          if (api.options().dragDisabled || event.button !== 0) return
          if (event.pointerType !== 'touch') api.transfer.pointerdown(event, key)
          else api.hold(key, event, () => api.transfer.pointerdown(event, key))
        },
      },
    }),
  }),
})

type BoardMoveTarget = { list: string; index: number }

function count(cells: BoardCells, lists: TransferLists, within: (place: BoardPlace) => boolean) {
  return cells.keys
    .filter((key) => within(cells.place.get(key)!))
    .reduce((total, key) => total + (lists[key]?.length ?? 0), 0)
}

// Once the hold starts a drag, touchmove is canceled: Chrome then keeps the pointer instead of panning.
// The board root holds the pointer: a card that holds it and remounts in a new column loses pointerup.
function holdThenDrag(
  card: HTMLElement,
  down: PointerEvent,
  start: () => void,
  holds: Set<() => void>,
) {
  let held = false
  let root: HTMLElement | null = null
  const capture = () => root?.setPointerCapture(down.pointerId)
  const keep = (event: PointerEvent) => {
    if (event.pointerId === down.pointerId) capture()
  }
  const timer = window.setTimeout(() => {
    if (!card.isConnected) return stop()
    held = true
    card.dataset.held = 'true'
    start()
    root = card.closest<HTMLElement>('[data-slot="board"]')
    try {
      capture()
    } catch {
      // The touch ended before the hold did: there is no drag to keep.
    }
    // On window, so it runs after the transfer's document listener captures on the card.
    window.addEventListener('pointermove', keep)
  }, HOLD_MS)
  const move = (event: PointerEvent) => {
    if (event.pointerId !== down.pointerId || held) return
    if (Math.hypot(event.clientX - down.clientX, event.clientY - down.clientY) > HOLD_SLOP) stop()
  }
  const end = (event: PointerEvent) => {
    if (event.pointerId === down.pointerId) stop()
  }
  const block = (event: TouchEvent) => {
    if (held) event.preventDefault()
  }
  const stop = () => {
    window.clearTimeout(timer)
    delete card.dataset.held
    card.removeEventListener('pointermove', move)
    card.removeEventListener('touchmove', block)
    window.removeEventListener('pointermove', keep)
    window.removeEventListener('pointerup', end)
    window.removeEventListener('pointercancel', end)
    holds.delete(stop)
  }
  card.addEventListener('pointermove', move)
  card.addEventListener('touchmove', block, { passive: false })
  window.addEventListener('pointerup', end)
  window.addEventListener('pointercancel', end)
  holds.add(stop)
}
