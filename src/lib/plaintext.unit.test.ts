import { describe, expect, it } from 'vitest'

import { excerptOf, readingMinutes } from '@/lib/articles'
import { leadText, plainText, plainTextExcerpt } from '@/lib/plaintext'

const text = (t: string) => ({
  type: 'text',
  version: 1,
  text: t,
  format: 0,
  mode: 'normal',
  style: '',
  detail: 0,
})
const body = {
  root: {
    type: 'root',
    version: 1,
    children: [
      {
        type: 'paragraph',
        version: 1,
        children: [
          text('Taught by '),
          {
            type: 'inlineBlock',
            version: 1,
            fields: { id: 'm1', blockType: 'mention', label: 'Ghosoun Ismail', type: 'person' },
          },
          text(' in Cairo.'),
          {
            type: 'inlineBlock',
            version: 1,
            fields: { id: 'f1', blockType: 'footnote', note: null },
          },
        ],
      },
    ],
  },
}

describe('plainText', () => {
  it('keeps a mention’s words and leaves footnotes out', () => {
    expect(plainText({ data: body as never })).toBe('Taught by Ghosoun Ismail in Cairo.')
  })

  it('feeds excerpts, so meta descriptions keep the names', () => {
    expect(excerptOf({ body } as never)).toBe('Taught by Ghosoun Ismail in Cairo.')
    expect(readingMinutes({ body } as never)).toBe(1)
  })

  it('clips Lexical rich text at a word boundary for plainTextExcerpt', () => {
    expect(plainTextExcerpt(null)).toBe('')
    expect(plainTextExcerpt(body as never)).toBe('Taught by Ghosoun Ismail in Cairo.')
    expect(plainTextExcerpt(body as never, 20)).toBe('Taught by Ghosoun…')
  })
})

describe('leadText', () => {
  it('takes the subtitle, on one line and clipped, before the main text', () => {
    expect(leadText('A line\n\nunder the title', body as never)).toBe('A line under the title')
    expect(leadText('A line under the title', body as never, 12)).toBe('A line under…')
  })

  it('falls back to the main text when the subtitle is missing or blank', () => {
    expect(leadText(null, body as never)).toBe('Taught by Ghosoun Ismail in Cairo.')
    expect(leadText('  ', body as never)).toBe('Taught by Ghosoun Ismail in Cairo.')
  })

  it("gives an article's subtitle as its excerpt", () => {
    expect(excerptOf({ body, subtitle: 'On ignorance' } as never)).toBe('On ignorance')
  })
})
