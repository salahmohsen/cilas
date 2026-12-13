import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'

import '../../components/arc/foundation.css'
import '../../app/(frontend)/styles.css'
import { renderInbox } from './one-inbox.test-utils'

afterEach(cleanup)

const box = (element: Element) => element.getBoundingClientRect()

describe('the Inbox header under a finger', () => {
  it('gives each type chip a 44 px target and keeps the header one row', async () => {
    await page.viewport(1024, 800)
    await renderInbox({ width: 752 })
    const types = await screen.findByRole('group', { name: 'Type' })
    await waitFor(() => expect(types).toBeVisible())
    for (const chip of within(types).getAllByRole('button')) {
      expect(box(chip).height).toBeGreaterThanOrEqual(44)
    }
    const header = document.querySelector('[data-portal-page-header]')!
    expect(box(header).height).toBeLessThanOrEqual(53)
  })
})
