import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

import { MARKDOWN_ELEMENTS } from '@/lib/markdown-elements'
import { newTab } from '@/lib/new-tab'

/** A list marker with nothing after it, as the editor leaves when a list is ended with Enter: it would print an empty bullet. */
const EMPTY_ITEM = /^[ \t]*(?:[-*+]|\d+[.)])[ \t]*(?:\n|$)/gm

/**
 * A session's description, stored as Markdown (ADR 0011), with the elements
 * the editor makes. Raw HTML never renders; a link to another site opens in a new tab.
 */
export function SessionMarkdown({ text, className }: { text: string; className?: string }) {
  return (
    <div className={className}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        allowedElements={[...MARKDOWN_ELEMENTS]}
        components={{
          a: ({ href, children }) => (
            <a href={href} {...newTab(href ?? '')}>
              {children}
            </a>
          ),
        }}
      >
        {text.replace(EMPTY_ITEM, '')}
      </ReactMarkdown>
    </div>
  )
}
