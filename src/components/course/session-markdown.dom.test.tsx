import { render } from '@testing-library/react'
import { expect, it } from 'vitest'

import { SessionMarkdown } from './session-markdown'

it('prints no empty bullet where the editor left a list marker with nothing after it', () => {
  const { container } = render(<SessionMarkdown text={'How films steer the eye.\n\n- '} />)
  expect(container.textContent).toBe('How films steer the eye.')
  expect(container.querySelector('li')).toBeNull()
})

it('keeps the list items that have words', () => {
  const { container } = render(<SessionMarkdown text={'- Framing\n- \n- Pacing'} />)
  expect([...container.querySelectorAll('li')].map((li) => li.textContent)).toEqual([
    'Framing',
    'Pacing',
  ])
})
