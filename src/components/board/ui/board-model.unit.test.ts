import { describe, expect, it } from 'vitest'

import { applyBoardMove, type BoardItem, type BoardMove } from './board-model'

const item = (id: string, column: string, row?: string) =>
  ({ id, column, row, label: id }) satisfies BoardItem
const move = (to: BoardMove['to'], index: number) =>
  ({
    item: 'a',
    from: { column: 'todo', row: to.row },
    to,
    index,
    reason: 'code',
  }) satisfies BoardMove

describe('applyBoardMove', () => {
  const items = [item('a', 'todo', 'r1'), item('b', 'done', 'r1'), item('c', 'done')]

  it('counts the whole column on a board without swimlanes, and keeps the row', () => {
    const next = applyBoardMove(items, move({ column: 'done' }, 0))
    expect(next.map((entry) => entry.id)).toEqual(['a', 'b', 'c'])
    expect(next[0]).toMatchObject({ column: 'done', row: 'r1' })
  })

  it('places by index inside the column on a board without swimlanes', () => {
    const next = applyBoardMove(items, move({ column: 'done' }, 1))
    expect(next.map((entry) => entry.id)).toEqual(['b', 'a', 'c'])
  })

  it('counts only the cell of its row on a swimlane board', () => {
    const lanes = [item('a', 'todo', 'r1'), item('b', 'done', 'r2'), item('c', 'done', 'r1')]
    const next = applyBoardMove(lanes, move({ column: 'done', row: 'r1' }, 0))
    expect(next.map((entry) => entry.id)).toEqual(['b', 'a', 'c'])
    expect(next[1]).toMatchObject({ column: 'done', row: 'r1' })
  })
})
