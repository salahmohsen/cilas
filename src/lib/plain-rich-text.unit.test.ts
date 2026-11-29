import { describe, expect, it } from 'vitest'

import { plainRichText } from './plain-rich-text'

const text = (value: string) => ({ type: 'text', text: value, format: 1, version: 1 })
const paragraph = (...children: unknown[]) => ({ type: 'paragraph', children, version: 1 })
const tree = (...children: unknown[]) =>
  ({ root: { type: 'root', children, version: 1 } }) as unknown as NonNullable<
    Parameters<typeof plainRichText>[0]
  >
const SECRET = { id: 7, title: 'secret draft', body: 'secret words' }

const link = (type: 'link' | 'autolink', fields: object, label: string) => ({
  type,
  fields,
  children: [text(label)],
  version: 3,
})

describe('plainRichText', () => {
  it('cuts the document of an internal link to its id, and keeps an outside address', () => {
    const outside = link('autolink', { linkType: 'custom', url: 'https://example.org' }, 'out')
    const inside = link(
      'link',
      { linkType: 'internal', newTab: true, doc: { relationTo: 'articles', value: SECRET } },
      'in',
    )
    expect(plainRichText(tree(paragraph(inside, outside)))).toEqual(
      tree(
        paragraph(
          {
            ...inside,
            fields: {
              linkType: 'internal',
              newTab: true,
              doc: { relationTo: 'articles', value: 7 },
            },
          },
          outside,
        ),
      ),
    )
  })

  it('drops every node that the plain look leaves out, with the document it holds', () => {
    const kept = paragraph(text('words'))
    const cut = plainRichText(
      tree(
        { type: 'upload', relationTo: 'media', value: SECRET },
        { type: 'relationship', relationTo: 'articles', value: SECRET },
        { type: 'block', fields: { blockType: 'personProfile', person: SECRET } },
        { type: 'block', fields: { blockType: 'relatedContent', document: { value: SECRET } } },
        { type: 'table', children: [kept] },
        { type: 'horizontalrule' },
        { type: 'a-node-added-later', value: SECRET },
        paragraph({ type: 'inlineBlock', fields: { blockType: 'footnote', note: SECRET } }),
        kept,
      ),
    )
    expect(cut).toEqual(tree(paragraph(), kept))
  })

  it('keeps a mention’s label alone, and cuts the text inside columns the same way', () => {
    const cut = plainRichText(
      tree({
        type: 'block',
        version: 2,
        fields: {
          blockType: 'columns',
          columnCount: '2',
          ratio: 'even',
          first: tree(
            paragraph({
              type: 'inlineBlock',
              version: 1,
              fields: { blockType: 'mention', label: 'Nour', type: 'person', person: SECRET },
            }),
          ),
          second: tree({ type: 'upload', value: SECRET }),
        },
      }),
    )
    expect(JSON.stringify(cut)).not.toContain('secret')
    expect(cut).toEqual(
      tree({
        type: 'block',
        version: 2,
        fields: {
          blockType: 'columns',
          columnCount: '2',
          ratio: 'even',
          first: tree(
            paragraph({
              type: 'inlineBlock',
              version: 1,
              fields: { blockType: 'mention', label: 'Nour' },
            }),
          ),
          second: tree(),
        },
      }),
    )
  })

  it('has nothing to cut in a description that is not there', () => {
    expect(plainRichText(undefined)).toBeUndefined()
    expect(plainRichText(null)).toBeUndefined()
  })
})
