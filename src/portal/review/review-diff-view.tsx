import { useTranslations } from 'next-intl'

import type { FieldChange, ReviewDiff } from '@/lib/review-diff'

import styles from './review.module.css'

/** Reviewed fields whose label is not among the owner page's `document.field` labels. */
export const DIFF_FIELDS: ReadonlySet<string> = new Set([
  'title',
  'body',
  'description',
  'epigraph',
  'bibliography',
  'facilitator_note',
  'content_warning',
])

/**
 * What changed in a submission, field by field: the old value above the new
 * one. Every value is a React text node, never markup. Removed and Added are
 * spoken, so colour and strike-through are not the only cue. A first
 * submission has no diff and draws nothing.
 */
export function ReviewDiffView({ diff }: { diff: ReviewDiff }): React.JSX.Element | null {
  const t = useTranslations('Portal')
  if (diff.kind === 'none') return null
  const label = (change: FieldChange) => {
    const field = DIFF_FIELDS.has(change.field)
      ? t(`review.field.${change.field}` as 'review.field.title')
      : t(`document.field.${change.field}` as 'document.field.cover_image')
    return 'locale' in change && change.locale
      ? t('review.changes.withLocale', {
          field,
          language: t(`document.option.teaching_languages.${change.locale}`),
        })
      : field
  }
  /** The labels of a select's values on one line; a value with no label shows as stored. */
  const joined = (field: string, values: string[]) => {
    const labels = values.map((value) => {
      const key = `document.option.${field}.${value}`
      return t.has(key as 'document.option.kind.other')
        ? t(key as 'document.option.kind.other')
        : value
    })
    return labels.length > 0 ? [labels.join(', ')] : []
  }
  const removed = (lines: string[]) =>
    lines.length > 0 && (
      <del className={styles.removed}>
        <span className="sr-only">{t('review.changes.removed')}</span>
        {lines.map((line, index) => (
          <p key={index} dir="auto">
            {line}
          </p>
        ))}
      </del>
    )
  const added = (lines: string[]) =>
    lines.length > 0 && (
      <ins className={styles.added}>
        <span className="sr-only">{t('review.changes.added')}</span>
        {lines.map((line, index) => (
          <p key={index} dir="auto">
            {line}
          </p>
        ))}
      </ins>
    )
  return (
    <section className={styles.changes} data-review-diff>
      <h3 className={styles.sectionTitle}>{t('review.changes.title')}</h3>
      {diff.kind === 'pruned' && <p className={styles.empty}>{t('review.changes.pruned')}</p>}
      {diff.kind === 'changes' && diff.changes.length === 0 && (
        <p className={styles.empty}>{t('review.changes.none')}</p>
      )}
      {diff.kind === 'changes' && diff.changes.length > 0 && (
        <dl className={styles.diff}>
          {diff.changes.map((change, index) => (
            <div key={index} className={styles.change}>
              <dt className={styles.term}>{label(change)}</dt>
              <dd className={styles.diffValue}>
                {change.kind === 'text' && (
                  <>
                    {removed(change.before === null ? [] : [change.before])}
                    {added(change.after === null ? [] : [change.after])}
                  </>
                )}
                {change.kind === 'list' && (
                  <>
                    {removed(change.removed)}
                    {added(change.added)}
                  </>
                )}
                {change.kind === 'options' && (
                  <>
                    {removed(joined(change.field, change.before))}
                    {added(joined(change.field, change.after))}
                  </>
                )}
                {change.kind === 'formatting' && (
                  <p className={styles.empty}>{t('review.changes.formatting')}</p>
                )}
                {change.kind === 'richText' &&
                  change.hunks.map((hunk, at) => (
                    <div key={at} className={styles.hunk}>
                      {removed(hunk.removed)}
                      {added(hunk.added)}
                    </div>
                  ))}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  )
}
