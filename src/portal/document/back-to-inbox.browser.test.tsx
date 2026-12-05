import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import '@/components/arc/foundation.css'

import { BackToInbox } from './back-to-inbox'

afterEach(() => {
  document.documentElement.removeAttribute('dir')
})

describe('BackToInbox', () => {
  it.each([
    ['ltr', 'none'],
    ['rtl', 'matrix(-1, 0, 0, 1, 0, 0)'],
  ])('links to the review row, its chevron pointing back in %s', (dir, transform) => {
    document.documentElement.dir = dir
    render(<BackToInbox href="/en/tower/inbox?item=articles:1" label="Back to Inbox" />)
    const link = screen.getByRole('link', { name: 'Back to Inbox' })
    expect(link).toHaveAttribute('href', '/en/tower/inbox?item=articles:1')
    expect(getComputedStyle(link.querySelector('svg')!).transform).toBe(transform)
  })
})
