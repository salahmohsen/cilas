import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'

import '../../components/arc/foundation.css'
import { IntlProvider } from '../../../testing/intl.test-utils'
import { FilterButton } from './filter-button'

const OPTIONS = [
  { value: 'public', label: 'Public' },
  { value: 'community', label: 'Community' },
]

afterEach(() => cleanup())

describe('FilterButton', () => {
  it('a second pick before the page answers the first keeps both', async () => {
    const asked: string[][] = []
    render(
      <IntlProvider locale="en">
        <FilterButton
          label="Visibility"
          icon={null}
          options={OPTIONS}
          values={[]}
          onChange={(values) => asked.push(values)}
        />
      </IntlProvider>,
    )
    await userEvent.click(screen.getByRole('button', { name: /Visibility/ }))
    await userEvent.click(await screen.findByRole('menuitemcheckbox', { name: /Public/ }))
    await userEvent.click(screen.getByRole('menuitemcheckbox', { name: /Community/ }))
    expect(asked).toEqual([['public'], ['public', 'community']])
    expect(screen.getByRole('menuitemcheckbox', { name: /Public/ })).toHaveAttribute(
      'aria-checked',
      'true',
    )
  })
})
