import { diffWords } from 'diff'

import type { ContentLang, Segment } from './thread-parts'

/** Under this share of kept text, word marks are noise: the old and new paragraphs show whole. */
const MIN_KEPT_SHARE = 0.4

/** The changed words of one paragraph, in reading order. */
export const wordMarks = (before: string, after: string, lang: ContentLang): Segment[] => {
  const segmenter = new Intl.Segmenter(lang === 'mixed' ? undefined : lang, {
    granularity: 'word',
  })
  const segments = diffWords(before, after, { intlSegmenter: segmenter }).map(
    ({ added, removed, value }): Segment => ({
      op: added ? 'add' : removed ? 'remove' : 'keep',
      text: value,
    }),
  )
  const kept = segments.reduce((sum, { op, text }) => (op === 'keep' ? sum + text.length : sum), 0)
  if (kept >= MIN_KEPT_SHARE * Math.max(before.length, after.length)) return segments
  return [
    { op: 'remove' as const, text: before },
    { op: 'add' as const, text: after },
  ].filter(({ text }) => text !== '')
}
