import { textOf, type Section } from '@/lib/article-body'
import type { Form } from '@/payload-types'

/** The headings a form's messages draw: every level the message editor allows. */
export const FORM_SECTION_HEADINGS = '.payload-form-note :is(h2, h3, h4)'

/**
 * The form's sections for "On this page": each heading in its messages, in
 * form order. Ids are `form-section-<n>`; the page gives the headings that
 * FORM_SECTION_HEADINGS selects the same ids.
 */
export const formSections = (fields: Form['fields']): Section[] =>
  (fields ?? [])
    .flatMap((block) =>
      block.blockType === 'message'
        ? (block.message?.root.children ?? []).filter((n) => n.type === 'heading')
        : [],
    )
    .map((node, i) => ({ id: `form-section-${i + 1}`, title: textOf(node) }))
