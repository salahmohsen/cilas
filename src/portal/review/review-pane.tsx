import { useFormatter, useLocale, useTranslations } from 'next-intl'
import { PORTAL_PATH } from '@/lib/portal-path'

import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { numberingSystemOf } from '@/lib/digits'
import { documentHref } from '@/lib/document-href'
import type { Reader } from '@/lib/reader'

import { DocumentBody } from './document-body'
import type { ReviewPane } from './pane-data'
import { ReviewActions, type ReviewActionsPane } from './review-actions'
import { ReviewBanner } from './review-banner'
import { ReviewDiffView } from './review-diff-view'
import { ReviewHistory } from './review-history'
import { reviewKey } from './review-key'
import styles from './review.module.css'

/** What the actions need of a pane. Slim on purpose: it crosses to the client. */
export const actionsPaneOf = (pane: ReviewPane, title: string): ReviewActionsPane => ({
  collection: pane.collection,
  id: pane.id,
  title,
  updatedAt: pane.read.updatedAt,
  waitsOnAdmin: pane.waitsOnAdmin,
  asked: pane.asked,
  requestedTier: pane.facts.kind === 'article' ? pane.facts.requestedTier : null,
  cycles: pane.cycles,
  live: pane.live,
  newFellows: pane.newFellows,
})

/** The facts row under the byline, as short phrases. */
function useFacts(pane: ReviewPane): string[] {
  const t = useTranslations('Portal')
  const format = useFormatter()
  const locale = useLocale() as Locale
  const { facts } = pane
  const option = (field: string, value: string) =>
    t(`document.option.${field}.${value}` as 'document.option.kind.other')
  const languages = (list: readonly string[]) =>
    format.list(list.map((language) => option('teaching_languages', language)))
  const parts: (string | false | null)[] = []
  if (facts.kind === 'article') {
    parts.push(
      facts.requestedTier &&
        t('review.facts.asksFor', { tier: option('requested_tier', facts.requestedTier) }),
      facts.translatedFrom &&
        t('review.facts.translatedFrom', {
          language: option('original_language', facts.translatedFrom),
        }),
      facts.tagCount > 0 && t('review.facts.tags', { n: facts.tagCount }),
    )
  } else if (facts.kind === 'course') {
    parts.push(
      option('course_type', facts.courseType),
      facts.mode.length > 0 && format.list(facts.mode.map((mode) => option('location', mode))),
      facts.languages.length > 0 &&
        t('review.facts.languages', { languages: languages(facts.languages) }),
      facts.startDate &&
        t('review.facts.startsOn', {
          date: format.dateTime(new Date(facts.startDate), {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            numberingSystem: numberingSystemOf(locale),
          }),
        }),
      facts.sessionCount > 0 && t('review.facts.sessions', { n: facts.sessionCount }),
    )
  } else if (facts.publicationKind) {
    parts.push(option('kind', facts.publicationKind))
  }
  if (facts.locales.length > 0) {
    parts.push(t('review.facts.titleIn', { languages: languages(facts.locales) }))
  }
  return parts.filter((part): part is string => Boolean(part))
}

/**
 * The To review pane of one document, top to bottom: the title, byline and
 * facts, the status banner, the history (open), what changed, the clamped body
 * with its link to the full page, and the decision (sticky at the bottom).
 */
export function ReviewPaneView({
  pane,
  user,
  rows,
}: {
  pane: ReviewPane
  user: Reader
  /** Every row of the list, oldest first, for the focus that follows a decision. */
  rows: { key: string; path: string }[]
}): React.JSX.Element {
  const t = useTranslations('Portal')
  const format = useFormatter()
  const title = pane.title ?? t('document.untitled')
  const facts = useFacts(pane)
  const locale = useLocale() as Locale
  const { collection, id, read } = pane
  const from = encodeURIComponent(reviewKey(collection, id))
  const latestNote = read.history.at(-1)?.note ?? null
  const doc = read.latest
  return (
    <article className={styles.pane} aria-label={t('review.pane')} data-review-pane>
      <header className={styles.paneHeader}>
        <h2 className={styles.paneTitle} tabIndex={-1} data-review-pane-title>
          <bdi>{title}</bdi>
        </h2>
        {pane.byline.length > 0 && <p className={styles.byline}>{format.list(pane.byline)}</p>}
        {facts.length > 0 && (
          <p className={styles.facts} data-facts>
            {facts.join(' · ')}
          </p>
        )}
      </header>
      <ReviewBanner statusKey={read.key} viewer="admin" latestNote={latestNote} />
      <ReviewHistory rows={read.history} open locale={locale} />
      <ReviewDiffView diff={pane.diff} />
      <DocumentBody
        collection={collection}
        doc={doc as never}
        sessions={read.sessions}
        user={user}
        clamp
      />
      {collection === 'publications' ? (
        <a
          className={styles.fullLink}
          href={documentHref({ collection, id, viewer: 'admin', waiting: false })}
        >
          {t('review.readFull.publications')}
        </a>
      ) : (
        <Link className={styles.fullLink} href={`${PORTAL_PATH}/${collection}/${id}?from=${from}`}>
          {t(`review.readFull.${collection}`)}
        </Link>
      )}
      <ReviewActions pane={actionsPaneOf(pane, title)} rows={rows} />
    </article>
  )
}
