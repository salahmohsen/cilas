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

/** Text collapsed to one line and clipped at a word boundary. */
export const clipText = (text: string, max = 160): string => {
  const flat = text.replace(/\s+/g, ' ').trim()
  if (flat.length <= max) return flat
  const cut = flat.lastIndexOf(' ', max)
  return `${flat.slice(0, cut > 0 ? cut : max).trimEnd()}…`
}

/** Plain text from a Lexical document, collapsed to one line and clipped at a word boundary. */
export const plainTextExcerpt = (
  data: SerializedEditorState | { root: unknown } | null | undefined,
  max = 160,
): string => (data ? clipText(plainText({ data }), max) : '')

/** What a preview says about a document: its subtitle, else the opening of its main text. */
export const leadText = (
  subtitle: string | null | undefined,
  data: SerializedEditorState | { root: unknown } | null | undefined,
  max = 160,
): string => clipText(subtitle ?? '', max) || plainTextExcerpt(data, max)
