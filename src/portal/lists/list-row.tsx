import Image from 'next/image'
import type { getFormatter, getTranslations } from 'next-intl/server'

import { PubChevron } from '@/components/pub-chevron'
import { RisoTile, WRITING_FIGURES } from '@/components/riso-tile'
import { courseTypeKey } from '@/fields/course-type'
import type { Locale } from '@/i18n/routing'
import { localDigits, numberingSystemOf } from '@/lib/digits'
import { documentHref, localizedLink } from '@/lib/document-href'
import { leadBadge } from '@/lib/review-status'

import styles from './lists.module.css'
import type { ListCollection } from './groups'
import { inboxHrefOf, underReview } from './item-actions'
import type { ListRow } from './rows'
import { StatusTag } from './status-tags'

export type PortalTranslator = Awaited<ReturnType<typeof getTranslations<'Portal'>>>
export type StudyFiltersTranslator = Awaited<ReturnType<typeof getTranslations<'Study.filters'>>>
export type Formatter = Awaited<ReturnType<typeof getFormatter>>

export type RowIntl = {
  t: PortalTranslator
  tStudy: StudyFiltersTranslator
  format: Formatter
  locale: Locale
  now: Date
}

type Viewer = 'owner' | 'admin'

const DAY = 86_400_000

/** When a row last changed, as relative time in the reader's digits. */
export const updatedWhen = (row: ListRow, { format, locale, now }: RowIntl) =>
  format.relativeTime(new Date(row.updatedAt), { now, numberingSystem: numberingSystemOf(locale) })

/** How long a row has waited on the admin, or null when it does not wait. */
export const waitingFor = (row: ListRow, { t, now }: RowIntl) => {
  if (!row.waitingSince) return null
  const days = Math.floor((now.getTime() - new Date(row.waitingSince).getTime()) / DAY)
  return days < 1 ? t('lists.meta.waitingToday') : t('lists.meta.waiting', { days })
}

type Course = NonNullable<ListRow['course']>

/** A course's type, or null. */
export const courseTypeOf = (course: Course, { tStudy }: Pick<RowIntl, 'tStudy'>) =>
  course.type ? tStudy(courseTypeKey(course.type)) : null

/** A course's cycle (season and year), or null. */
export const courseCycleOf = (course: Course, { tStudy, locale }: RowIntl) =>
  [
    course.season && tStudy(`seasons.${course.season}`),
    course.year !== null && localDigits(course.year, locale),
  ]
    .filter(Boolean)
    .join(' ') || null

/** How many of a course's sessions were held, or null when it has none. */
export const courseHeldOf = (course: Course, { t }: RowIntl) =>
  course.total > 0 ? t('lists.meta.held', { held: course.held, total: course.total }) : null

const present = (part: string | null | false | undefined): part is string => Boolean(part)

/** The words for a row with no title yet. */
export const untitledKeyOf = (collection: ListCollection) =>
  collection === 'articles' ? 'lists.untitledArticle' : 'lists.untitledCourse'

/**
 * A row's one quiet line, as the public cards' and rows' meta: `figure` is the
 * date-like part in the figure face (a course's cycle, an article's last
 * change), `words` the rest (a course's type; an article's authors for an
 * admin, else its tier). Everything else is in the side panel.
 */
export const rowLineOf = (row: ListRow, viewer: Viewer, intl: RowIntl) => {
  const { t, format } = intl
  if (row.course)
    return {
      figure: courseCycleOf(row.course, intl),
      words: [courseTypeOf(row.course, intl)].filter(present),
    }
  return {
    figure: updatedWhen(row, intl),
    words: [
      viewer === 'admin' && row.owners.length > 0
        ? format.list(row.owners)
        : row.tier && t(`lists.tier.${row.tier}`),
    ].filter(present),
  }
}

/** The facts the side panel lists under Details for a row: what the row's line holds, and what it leaves out. */
export const panelFactsOf = (row: ListRow, viewer: Viewer, intl: RowIntl): string[] => {
  const { t, format } = intl
  const admin = viewer === 'admin'
  return [
    row.course && courseTypeOf(row.course, intl),
    row.course && courseCycleOf(row.course, intl),
    row.course && courseHeldOf(row.course, intl),
    row.tier && t(`lists.tier.${row.tier}`),
    admin && row.owners.length > 0 && format.list(row.owners),
    admin && waitingFor(row, intl),
    t('lists.meta.updated', { when: updatedWhen(row, intl) }),
  ].filter(present)
}

/**
 * Where a row's title goes when it is opened in a new tab: the Inbox for an
 * item under review, else the document's portal page. A plain click or Enter
 * opens the side panel instead, which holds every way on.
 */
const rowHrefOf = (row: ListRow, viewer: Viewer, locale: Locale) =>
  underReview(row.key)
    ? inboxHrefOf(row.collection, row.id, locale)
    : localizedLink(
        documentHref({ collection: row.collection, id: row.id, viewer, waiting: false }),
        locale,
      )

/** The id of a row's line, which its title link names as its description. */
const lineIdOf = (row: ListRow) => `list-row-${row.id}-line`

/** A row's title link, the row's one target: its overlay covers the whole card or row. A plain click or Enter opens the side panel (`ListPanel`). */
function RowTitle({
  row,
  viewer,
  className,
  t,
  locale,
}: { row: ListRow; viewer: Viewer; className: string } & Pick<RowIntl, 't' | 'locale'>) {
  return (
    <a
      href={rowHrefOf(row, viewer, locale)}
      className={className}
      data-row-title
      data-open-id={row.id}
      aria-describedby={lineIdOf(row)}
    >
      <span className={styles.titleText}>
        <bdi>{row.title ?? t(untitledKeyOf(row.collection))}</bdi>
      </span>
    </a>
  )
}

/** The line figure a coverless item prints on the bare paper: an open book for a course (as a course space on Home), folios for an article. */
const PAPER_FIGURE: Record<ListCollection, string> = {
  courses: WRITING_FIGURES.olive,
  articles: WRITING_FIGURES.cobalt,
}

/**
 * The art of an item, on its card and in its side panel: its cover, rimless
 * and unscrimmed, or the public risograph tile on the bare paper (no ink, a
 * hairline frame, its collection's muted figure), as Home's coverless
 * spaces. Full inks would outshout the status tag on a list of drafts.
 */
export function ItemArt({
  collection,
  cover,
  sizes,
}: {
  collection: ListCollection
  cover: { url: string; position?: string } | null
  sizes: string
}) {
  return cover ? (
    <Image
      src={cover.url}
      alt=""
      fill
      sizes={sizes}
      style={cover.position ? { objectPosition: cover.position } : undefined}
    />
  ) : (
    <RisoTile ink="paper" figure={PAPER_FIGURE[collection]} />
  )
}

/**
 * One card of the grid, as the public course and writing cards: the cover
 * (or the paper tile) from rule to rule, the quiet line with the one
 * status tag that says what changed last, then the title. The whole card is
 * one target, the title link: it opens the side panel, which holds the
 * actions.
 */
export function ListCard({
  row,
  viewer,
  ...intl
}: { row: ListRow; viewer: Viewer } & RowIntl): React.JSX.Element {
  const { figure, words } = rowLineOf(row, viewer, intl)
  return (
    <li className={`pub-study-card ${styles.card}`} data-glide-id={`row-${row.id}`}>
      <div aria-hidden className="pub-study-card-media pub-study-card-media-default" data-slot>
        <ItemArt
          collection={row.collection}
          cover={row.cover ? { url: row.cover } : null}
          sizes="(width <= 613px) 100vw, 320px"
        />
      </div>
      <div className="pub-study-card-body">
        <p id={lineIdOf(row)} className={styles.cardMeta}>
          <span className={styles.cardMetaText} data-meta>
            {words.length > 0 && <span className={styles.metaWords}>{words.join(' · ')}</span>}
            {words.length > 0 && figure && ' · '}
            {figure && <span className={styles.metaFigure}>{figure}</span>}
          </span>
          <StatusTag badge={leadBadge(row.key)} t={intl.t} />
        </p>
        <RowTitle
          row={row}
          viewer={viewer}
          className={`pub-study-card-title ${styles.title}`}
          t={intl.t}
          locale={intl.locale}
        />
      </div>
    </li>
  )
}

/**
 * One row of the list view, as the public article and course rows: the
 * figure on its rail (a course's cycle, an article's last change), the title
 * over its words, the one status tag, the chevron. Under a fine pointer it
 * opens as they do, to its cover and an Open line. The whole row is one
 * target, the title link: it opens the side panel.
 */
export function ListLine({
  row,
  viewer,
  ...intl
}: { row: ListRow; viewer: Viewer } & RowIntl): React.JSX.Element {
  const { figure, words } = rowLineOf(row, viewer, intl)
  return (
    <li
      className={`pub-reveal-row ${styles.line}`}
      data-glide-id={`row-${row.id}`}
      data-cover={row.cover ? '' : undefined}
    >
      {row.cover ? (
        <span aria-hidden className="pub-reveal-cover">
          <ItemArt collection={row.collection} cover={{ url: row.cover }} sizes="100vw" />
        </span>
      ) : null}
      <span className={`pub-reveal-meta ${styles.lineFigure}`} data-meta>
        {figure}
      </span>
      <div className={`pub-reveal-main ${styles.lineMain}`}>
        <RowTitle
          row={row}
          viewer={viewer}
          className={`pub-reveal-link ${styles.lineTitle}`}
          t={intl.t}
          locale={intl.locale}
        />
        {words.length > 0 && <span className={styles.lineWords}>{words.join(' · ')}</span>}
        <span aria-hidden className="pub-reveal-cta">
          <span>{intl.t('lists.panel.open')}</span>
          <PubChevron />
        </span>
      </div>
      <span id={lineIdOf(row)} className={styles.lineStatus}>
        <StatusTag badge={leadBadge(row.key)} t={intl.t} />
      </span>
      <PubChevron className={`pub-reveal-chevron ${styles.lineChevron}`} />
    </li>
  )
}
