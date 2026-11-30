import { localDigits } from '@/lib/digits'
import type { Footnote } from '@/lib/footnotes'

/**
 * The notes written in the editor, numbered as marked in the text. The marks
 * link to `#fn-N` here, so every page that draws an article's text draws this
 * list under it. It draws nothing when the text has no notes.
 */
export function ArticleFootnotes({
  footnotes,
  title,
  backLabel,
  locale,
  renderNote,
}: {
  footnotes: readonly Footnote[]
  title: string
  /** Names the number link that goes back to the mark in the text. */
  backLabel: string
  /** The language of the text, which writes the numbers. */
  locale: string
  /** Draws one note; the caller resolves the references inside it. */
  renderNote: (footnote: Footnote) => React.ReactNode
}): React.JSX.Element | null {
  if (footnotes.length === 0) return null
  return (
    <section aria-labelledby="footnotes-title" className="mt-10 border-t border-border pt-6">
      <h2 className="mb-4 text-base font-medium" id="footnotes-title">
        {title}
      </h2>
      <ol className="article-footnotes">
        {footnotes.map((f) => (
          // dir="auto": the number sits on the side where the note starts.
          <li dir="auto" id={`fn-${f.number}`} key={f.id}>
            <a
              aria-label={`${backLabel} (${localDigits(f.number, locale)})`}
              className="footnote-number"
              href={`#fnref-${f.number}`}
            >
              {localDigits(f.number, locale)}
            </a>
            {renderNote(f)}
          </li>
        ))}
      </ol>
    </section>
  )
}
