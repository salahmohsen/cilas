import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import type { ReviewDiff } from '@/lib/review-diff'

import { IntlProvider } from '../../../testing/intl.test-utils'
import { ReviewDiffView } from './review-diff-view'

afterEach(cleanup)

const show = (diff: ReviewDiff, locale: 'en' | 'ar' = 'en') =>
  render(
    <IntlProvider locale={locale}>
      <ReviewDiffView diff={diff} />
    </IntlProvider>,
  )

describe('ReviewDiffView', () => {
  it('old above new, with Removed and Added text', () => {
    const view = show({
      kind: 'changes',
      changes: [
        { field: 'title', locale: 'en', kind: 'text', before: 'Old title', after: 'New title' },
      ],
    })
    expect(screen.getByRole('heading', { name: 'What changed' })).toBeInTheDocument()
    const row = view.container.querySelector('dl > div')!
    expect(within(row as HTMLElement).getByText('Title (English)')).toBeInTheDocument()
    const del = row.querySelector('del')!
    const ins = row.querySelector('ins')!
    expect(del).toHaveTextContent('Removed')
    expect(del).toHaveTextContent('Old title')
    expect(ins).toHaveTextContent('Added')
    expect(ins).toHaveTextContent('New title')
    expect(del.compareDocumentPosition(ins) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(del).getByText('Removed')).toHaveClass('sr-only')
  })

  it('shows markup in a value as text, never as elements', () => {
    const view = show({
      kind: 'changes',
      changes: [
        {
          field: 'title',
          locale: null,
          kind: 'text',
          before: null,
          after: '<img src=x onerror=alert(1)>',
        },
      ],
    })
    expect(view.container.querySelector('img')).toBeNull()
    expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeInTheDocument()
  })

  it('rich text shows removed and added paragraphs, and people show names', () => {
    const view = show({
      kind: 'changes',
      changes: [
        {
          field: 'body',
          locale: 'en',
          kind: 'richText',
          hunks: [{ removed: ['Gone'], added: ['One', 'Two'] }],
        },
        { field: 'authors', kind: 'people', added: ['Mona'], removed: ['Sami'] },
      ],
    })
    expect(view.container.querySelectorAll('ins p')).toHaveLength(3)
    expect(view.container.querySelector('del')).toHaveTextContent('Gone')
    expect(screen.getByText('Mona').closest('ins')).not.toBeNull()
    expect(screen.getByText('Sami').closest('del')).not.toBeNull()
  })

  it('says so when the earlier version is gone, and when nothing differs', () => {
    show({ kind: 'pruned' })
    expect(screen.getByText('The earlier version is no longer stored.')).toBeInTheDocument()
    cleanup()
    show({ kind: 'changes', changes: [] })
    expect(screen.getByText('Nothing changed in the fields shown here.')).toBeInTheDocument()
  })

  it('shows nothing for a first submission', () => {
    const view = show({ kind: 'none' })
    expect(view.container).toBeEmptyDOMElement()
  })

  it('names the language in Arabic', () => {
    show(
      {
        kind: 'changes',
        changes: [{ field: 'title', locale: 'ar', kind: 'text', before: 'أ', after: 'ب' }],
      },
      'ar',
    )
    expect(screen.getByText('العنوان (العربية)')).toBeInTheDocument()
  })
})
