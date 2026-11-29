import type { Course } from '@/payload-types'
import { relId } from '@/lib/relation'

type RichText = NonNullable<Course['description']>

type Node = {
  type?: string
  children?: Node[]
  fields?: Record<string, unknown>
  [key: string]: unknown
}

/** The node types whose own keys hold no related document. */
const AS_WRITTEN = new Set([
  'root',
  'paragraph',
  'text',
  'linebreak',
  'tab',
  'list',
  'listitem',
  'heading',
  'quote',
])

const COLUMNS = ['first', 'second', 'third', 'fourth'] as const

const linkFields = ({ linkType, url, newTab, doc }: Record<string, unknown>) => {
  const target = doc as { relationTo?: unknown; value?: unknown } | null | undefined
  return {
    linkType,
    ...(url === undefined ? {} : { url }),
    ...(newTab === undefined ? {} : { newTab }),
    ...(target
      ? { doc: { relationTo: target.relationTo, value: relId(target.value as never) } }
      : {}),
  }
}

/** The fields the plain look draws a node's fields from, or null to leave the node out. */
const fieldsOf = (type: string, fields: Record<string, unknown>) => {
  if (type === 'link' || type === 'autolink') return linkFields(fields)
  if (type === 'inlineBlock' && fields.blockType === 'mention')
    return { blockType: 'mention', label: fields.label }
  if (type === 'block' && fields.blockType === 'columns')
    return {
      blockType: 'columns',
      columnCount: fields.columnCount,
      ratio: fields.ratio,
      ...Object.fromEntries(
        COLUMNS.flatMap((key) => {
          const column = plainRichText(fields[key] as RichText | null | undefined)
          return column ? [[key, column]] : []
        }),
      ),
    }
  return null
}

const cut = (node: Node): Node[] => {
  const type = node.type ?? ''
  const fields = AS_WRITTEN.has(type) ? undefined : fieldsOf(type, node.fields ?? {})
  if (fields === null) return []
  return [
    {
      ...node,
      ...(fields ? { fields } : {}),
      ...(node.children ? { children: node.children.flatMap(cut) } : {}),
    },
  ]
}

/**
 * A rich text cut to what `RichTextField plain` draws, to send to a browser. A
 * related document is cut to its id, because a read fills it in whole, also one
 * the reader may not read. It keeps only the node types named here, so a new
 * kind of node stays out until this names it.
 */
export const plainRichText = (data: RichText | null | undefined): RichText | undefined =>
  data
    ? { ...data, root: cut(data.root as unknown as Node)[0] as unknown as RichText['root'] }
    : undefined
