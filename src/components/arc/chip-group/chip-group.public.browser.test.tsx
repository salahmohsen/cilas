import { render, screen } from '@testing-library/react'
import { useState } from 'react'
import { expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'

import '../foundation.css'
import '../../../app/(frontend)/skin.css'
import { ChipGroup } from './chip-group'

const INK = 'rgb(33, 32, 28)'
const RULE = 'rgb(233, 232, 230)'
const CLEAR = 'rgba(0, 0, 0, 0)'

function Types() {
  const [value, setValue] = useState<string[]>([])
  return (
    <ChipGroup
      label="Type"
      multiple={false}
      options={[
        { value: 'course', label: 'Course 3' },
        { value: 'article', label: 'Article 2' },
      ]}
      value={value}
      onValueChange={setValue}
    />
  )
}

const surfaceOf = (chip: HTMLElement) =>
  chip.querySelector<HTMLElement>('[data-selected] > :first-child')!

it('a chip is a word on a hairline, and on it takes an ink edge and no tint', async () => {
  render(<Types />)
  const course = screen.getByRole('button', { name: 'Course 3' })
  const rest = getComputedStyle(surfaceOf(course))
  expect(rest.borderTopColor).toBe(RULE)
  expect(rest.backgroundColor).toBe(CLEAR)
  expect(getComputedStyle(course).fontWeight).toBe('400')

  course.focus()
  await userEvent.keyboard('{Enter}')
  await expect.element(course).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => getComputedStyle(surfaceOf(course)).borderTopColor).toBe(INK)
  expect(getComputedStyle(surfaceOf(course)).backgroundColor).toBe(CLEAR)
  expect(getComputedStyle(course).color).toBe(INK)
})
