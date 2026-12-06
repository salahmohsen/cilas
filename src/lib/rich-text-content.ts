import { isRelation as isObject } from '@/lib/relation'

type Node = { type?: string; text?: unknown; children?: unknown[] }

const WRAPPERS = new Set([
  'root',
  'paragraph',
  'heading',
  'quote',
  'list',
  'listitem',
  'linebreak',
  'tab',
])

const hasContent = (node: unknown): boolean => {
  if (!isObject<Node>(node)) return false
  if (typeof node.text === 'string') return node.text.trim() !== ''
  if (node.type !== undefined && !WRAPPERS.has(node.type)) return true
  return (node.children ?? []).some(hasContent)
}

/**
 * Whether rich text holds anything a reader sees: text, or a node that is not
 * a wrapper (an upload, a block). A cleared editor saves empty paragraphs, not
 * null, so Payload's fallback to the other language skips it.
 */
export const richTextHasContent = (value: unknown): boolean =>
  isObject<{ root?: unknown }>(value) && hasContent(value.root)
