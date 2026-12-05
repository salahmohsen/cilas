/** A Lexical value of one paragraph, as a rich-text field stores it. */
export const richText = (text: string) =>
  ({
    root: {
      type: 'root',
      format: '',
      indent: 0,
      version: 1,
      direction: 'ltr',
      children: [
        {
          type: 'paragraph',
          format: '',
          indent: 0,
          version: 1,
          direction: 'ltr',
          textFormat: 0,
          children: [
            { type: 'text', text, format: 0, mode: 'normal', style: '', detail: 0, version: 1 },
          ],
        },
      ],
    },
  }) as never
