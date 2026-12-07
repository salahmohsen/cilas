import type { TextField } from 'payload'

/** The line under a title. Cards, link previews and the SEO Generate button use it before the body. */
export const subtitleField: TextField = {
  name: 'subtitle',
  type: 'text',
  localized: true,
  admin: {
    description:
      'One line under the title, e.g. “An introduction to translation studies”. Cards, link previews and the SEO Generate button use it first, before the main text.',
  },
}
