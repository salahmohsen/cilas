import { useLocale, useTranslations } from 'next-intl'

import { ArticleFootnotes } from '@/components/article/article-footnotes'
import { ResolvedRichTextField } from '@/components/resolved-rich-text-field'
import { RichTextScope } from '@/components/rich-text-scope'
import { footnotesOf } from '@/lib/footnotes'
import { plainText } from '@/lib/plaintext'
import type { Reader } from '@/lib/reader'
import type { ReviewedCollection } from '@/lib/reviewed-fields'
import { textDirection } from '@/lib/text-direction'
import type { Article, Course, Publication, Session } from '@/payload-types'

import { CourseBody } from '@/components/course/course-body'
import { BodyClamp } from './body-clamp'
import { ReviewedRows } from './reviewed-rows'
import styles from './review.module.css'

type Doc = { articles: Article; courses: Course; publications: Publication }

/**
 * What a reviewed document says, without the page around it: an article's
 * text and a course's body as the public pages set them, and for every
 * collection the reviewed fields no body draws. It has no heading and no card. With `clamp` the body stops at 320 px
 * behind Show more (the review pane); the reviewed rows are never clamped.
 */
export function DocumentBody<C extends ReviewedCollection>({
  collection,
  doc,
  sessions = [],
  clamp = false,
  user = null,
}: {
  collection: C
  doc: Doc[C]
  sessions?: readonly Session[]
  clamp?: boolean
  user?: Reader
}): React.JSX.Element {
  const t = useTranslations('Portal.document')
  const tArticle = useTranslations('Article')
  const locale = useLocale()

  let body: React.ReactNode = null
  if (collection === 'articles') {
    const text = (doc as Article).body
    if (text) {
      const dir = textDirection(plainText({ data: text }))
      const footnotes = footnotesOf(text)
      const textLocale = dir === 'rtl' ? 'ar' : 'en'
      body = (
        <div dir={dir} lang={textLocale}>
          <ResolvedRichTextField
            className="article-prose pub-article-prose"
            data={text}
            footnoteLabel={tArticle('footnote')}
            footnoteLocale={textLocale}
            footnotes={footnotes}
            user={user}
          />
          <ArticleFootnotes
            backLabel={tArticle('backToText')}
            footnotes={footnotes}
            locale={textLocale}
            renderNote={(f) => (
              <ResolvedRichTextField
                className="article-prose article-prose--notes"
                data={f.note}
                user={user}
              />
            )}
            title={tArticle('footnotes')}
          />
        </div>
      )
    }
  } else if (collection === 'courses') {
    // The public page gives the course the same scope, so a reference in the description reads alike.
    body = (
      <div>
        <RichTextScope data={doc} locale={locale} user={user}>
          <CourseBody course={doc as Course} sessions={sessions} />
        </RichTextScope>
      </div>
    )
  }

  return (
    <div className={styles.body} data-document-body>
      {body &&
        (clamp ? (
          <BodyClamp showMore={t('showMore')} showLess={t('showLess')}>
            {body}
          </BodyClamp>
        ) : (
          body
        ))}
      <ReviewedRows collection={collection} doc={doc} />
    </div>
  )
}
