import type { SerializedEditorState } from '@payloadcms/richtext-lexical/lexical'
import { convertLexicalToPlaintext } from '@payloadcms/richtext-lexical/plaintext'
import { flattenRichTextColumns } from '@/lib/flatten-rich-text-columns'

export const plainText = ({ data }: { data: SerializedEditorState | { root: unknown } }): string =>
  convertLexicalToPlaintext({
    data: flattenRichTextColumns(data as SerializedEditorState),
    converters: {
      inlineBlocks: {
        mention: ({ node }) => String((node.fields as { label?: string }).label ?? ''),
      },
    },
  })

/** Plain text from a Lexical document, collapsed to one line and clipped at a word boundary. */
export const plainTextExcerpt = (
  data: SerializedEditorState | { root: unknown } | null | undefined,
  max = 160,
): string => {
  if (!data) return ''
  const text = plainText({ data }).replace(/\s+/g, ' ').trim()
  if (text.length <= max) return text
  const cut = text.lastIndexOf(' ', max)
  return `${text.slice(0, cut > 0 ? cut : max).trimEnd()}…`
}
