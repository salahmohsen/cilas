import { describe, expect, it } from 'vitest'

import { richTextHasContent } from '@/lib/rich-text-content'

const root = (...children: object[]) => ({ root: { type: 'root', version: 1, children } })
const paragraph = (...children: object[]) => ({ type: 'paragraph', version: 1, children })
const text = (value: string) => ({ type: 'text', version: 1, text: value })

describe('richTextHasContent', () => {
  it('is false for nothing, no nodes and nodes without text', () => {
    expect(richTextHasContent(null)).toBe(false)
    expect(richTextHasContent(undefined)).toBe(false)
    expect(richTextHasContent({})).toBe(false)
    expect(richTextHasContent(root())).toBe(false)
    expect(richTextHasContent(root(paragraph()))).toBe(false)
    expect(richTextHasContent(root(paragraph(), paragraph(), paragraph()))).toBe(false)
    expect(richTextHasContent(root(paragraph(text('')), paragraph(text('  \n'))))).toBe(false)
    expect(richTextHasContent(root({ type: 'heading', tag: 'h2', version: 1, children: [] }))).toBe(
      false,
    )
  })

  it('is true for text, however deep', () => {
    expect(richTextHasContent(root(paragraph(text('Hello'))))).toBe(true)
    expect(richTextHasContent(root(paragraph(), paragraph(text('نص'))))).toBe(true)
    const item = { type: 'listitem', version: 1, children: [text('one')] }
    expect(richTextHasContent(root({ type: 'list', version: 1, children: [item] }))).toBe(true)
  })

  it('is true for a body of an upload or a block with no text', () => {
    expect(richTextHasContent(root({ type: 'upload', version: 1, value: 3 }))).toBe(true)
    expect(richTextHasContent(root({ type: 'block', version: 1, fields: {} }))).toBe(true)
  })
})
