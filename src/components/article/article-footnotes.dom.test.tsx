import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { footnotesOf } from '@/lib/footnotes'

import { ArticleFootnotes } from './article-footnotes'

afterEach(cleanup)

const note = (text: string) => ({
  root: { type: 'root', children: [{ type: 'paragraph', children: [{ type: 'text', text }] }] },
})
const mark = (id: string, text: string) => ({
  type: 'inlineBlock',
  fields: { id, blockType: 'footnote', note: note(text) },
})
const body = (...marks: ReturnType<typeof mark>[]) => ({
  root: { type: 'root', children: [{ type: 'paragraph', children: marks }] },
})

const draw = (footnotes: ReturnType<typeof footnotesOf>, locale = 'en') =>
  render(
    <ArticleFootnotes
      backLabel="Back to the text"
      footnotes={footnotes}
      locale={locale}
      renderNote={(f) => <span>{f.id}</span>}
      title="Notes"
    />,
  )

describe('ArticleFootnotes', () => {
  it('draws the target of every #fn-N mark, in reading order, with a link back', () => {
    draw(footnotesOf(body(mark('a', 'first'), mark('b', 'second'))))
    const items = within(screen.getByRole('region', { name: 'Notes' })).getAllByRole('listitem')
    expect(items.map((item) => item.id)).toEqual(['fn-1', 'fn-2'])
    expect(within(items[1]!).getByRole('link', { name: 'Back to the text (2)' })).toHaveAttribute(
      'href',
      '#fnref-2',
    )
    expect(items.map((item) => item.textContent)).toEqual(['1a', '2b'])
  })

  it('writes the numbers in the language of the text', () => {
    draw(footnotesOf(body(mark('a', 'first'))), 'ar')
    expect(screen.getByRole('link', { name: 'Back to the text (١)' })).toBeInTheDocument()
  })

  it('draws nothing when the text has no notes', () => {
    const { container } = draw([])
    expect(container.textContent).toBe('')
  })
})
