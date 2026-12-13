import { cleanup } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import '../../components/arc/foundation.css'
import '../../app/(frontend)/skin.css'
import '../theme/tokens.css'
import type { ReviewHistoryRow } from '@/lib/review-history'

import { renderWithIntl } from '../../../testing/intl.test-utils'
import { ReviewBanner } from './review-banner'
import { ReviewHistory } from './review-history'

afterEach(cleanup)

const note = 'First paragraph.\n\nSecond paragraph.'

const whiteSpaceOf = (text: string) =>
  getComputedStyle(
    [...document.querySelectorAll<HTMLElement>('[dir="auto"]')].find((node) =>
      node.textContent?.startsWith(text),
    )!,
  ).whiteSpace

describe('reviewer notes', () => {
  it('the banner note keeps its line breaks', () => {
    renderWithIntl(<ReviewBanner statusKey="changes_requested" viewer="owner" latestNote={note} />)
    expect(whiteSpaceOf('First paragraph.')).toBe('pre-line')
  })

  it('a history note keeps its line breaks', () => {
    const rows: ReviewHistoryRow[] = [
      {
        at: '2036-03-05T10:00:00.000Z',
        from: 'submitted',
        to: 'changes_requested',
        request: null,
        note,
        actorName: 'Sam',
      },
    ]
    renderWithIntl(<ReviewHistory rows={rows} open locale="en" />)
    expect(whiteSpaceOf('First paragraph.')).toBe('pre-line')
  })
})
