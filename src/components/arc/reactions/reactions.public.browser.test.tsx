import { render, screen } from '@testing-library/react'
import { Lightbulb, ThumbsUp } from 'lucide-react'
import { expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'

import { mouse } from '../../../../testing/pointer.test-utils'

import '../foundation.css'
import '../../../app/(frontend)/skin.css'
import { Reactions } from './reactions'

const INK = 'rgb(33, 32, 28)'
const RULE = 'rgb(233, 232, 230)'
const WHITE = 'rgb(255, 255, 255)'
const AWAY_FROM_THE_CHIPS = { x: 1100, y: 700 }

const options = [
  { id: 'like', label: 'Like', icon: ThumbsUp },
  { id: 'idea', label: 'Insightful', icon: Lightbulb },
]

it('a reaction is a square chip on a hairline, and the viewer’s own takes an ink edge and no tint', async () => {
  render(<Reactions options={options} defaultValue={[{ id: 'idea', count: 4, reacted: false }]} />)
  const chip = screen.getByRole('button', { name: 'Insightful, 4 reactions' })
  await mouse.move(AWAY_FROM_THE_CHIPS)
  const rest = getComputedStyle(chip)
  expect(rest.borderTopColor).toBe(RULE)
  expect(rest.borderTopLeftRadius).toBe('2px')
  expect(rest.backgroundColor).toBe(WHITE)
  expect(
    getComputedStyle(screen.getByRole('button', { name: 'Add reaction' })).borderTopLeftRadius,
  ).toBe('2px')

  chip.focus()
  await userEvent.keyboard('{Enter}')
  const mine = screen.getByRole('button', { name: 'Insightful, 5 reactions, including yours' })
  await expect.element(mine).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => getComputedStyle(mine).borderTopColor).toBe(INK)
  expect(getComputedStyle(mine).backgroundColor).toBe(WHITE)
  expect(getComputedStyle(mine).color).toBe(INK)
})
