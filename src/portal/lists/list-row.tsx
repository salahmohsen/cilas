import Image from 'next/image'
import type { getFormatter, getTranslations } from 'next-intl/server'

import { Badge } from '@/components/arc/badge/badge'
import { ButtonGroup } from '@/components/arc/button-group/button-group'
import { courseTypeKey } from '@/fields/course-type'
import type { Locale } from '@/i18n/routing'
import { localDigits, numberingSystemOf } from '@/lib/digits'
import { applicantsHref, documentHref, localizedLink } from '@/lib/document-href'
import { statusBadge, type StatusKey } from '@/lib/review-status'

import styles from './lists.module.css'
import type { ListCollection } from './groups'
import { inboxHrefOf, itemActionsOf, underReview } from './item-actions'
import type { ListRow } from './rows'
import { STATUS_ICONS } from './status-icons'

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
export const courseTypeOf = (course: Course, { tStudy }: RowIntl) =>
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

const articleMeta = (row: ListRow, viewer: 'owner' | 'admin', intl: RowIntl): string[] => {
  const { t, format } = intl
  const owner = viewer === 'admin'
  return [
    t('lists.meta.updated', { when: updatedWhen(row, intl) }),
    row.tier && t(`lists.tier.${row.tier}`),
    owner && row.owners.length > 0 && format.list(row.owners),
    owner && waitingFor(row, intl),
  ].filter(present)
}

const courseMeta = (course: Course, intl: RowIntl): string[] =>
  [courseTypeOf(course, intl), courseCycleOf(course, intl)].filter(present)

/** The facts a row shows under its title: when, tier, owners and waiting time for an article; type, cycle and sessions for a course. */
/** The words for a row with no title yet. */
export const untitledKeyOf = (collection: ListCollection) =>
  collection === 'articles' ? 'lists.untitledArticle' : 'lists.untitledCourse'

export const rowMetaOf = (row: ListRow, viewer: 'owner' | 'admin', intl: RowIntl): string[] =>
  row.course ? courseMeta(row.course, intl) : articleMeta(row, viewer, intl)

/**
 * Where a row's title goes: the Inbox for an item under review, else the
 * document's portal page. Only the second opens the side panel on a plain click.
 */
const rowLinkOf = (row: ListRow, viewer: 'owner' | 'admin', locale: Locale) =>
  underReview(row.key)
    ? { href: inboxHrefOf(row.collection, row.id, locale), panel: false }
    : {
        href: localizedLink(
          documentHref({ collection: row.collection, id: row.id, viewer, waiting: false }),
          locale,
        ),
        panel: true,
      }

/** A row's title link. A plain click opens the side panel (`ListPanel`), or the Inbox for an item under review; the link still goes to the page. */
export function RowTitle({
  row,
  viewer,
  t,
  locale,
}: { row: ListRow; viewer: 'owner' | 'admin' } & Pick<RowIntl, 't' | 'locale'>) {
  const { href, panel } = rowLinkOf(row, viewer, locale)
  return (
    <a
      href={href}
      className={styles.title}
      data-row-title
      data-open-id={panel ? row.id : undefined}
    >
      <span className={styles.titleText}>
        <bdi>{row.title ?? t(untitledKeyOf(row.collection))}</bdi>
      </span>
    </a>
  )
}

/** The status tags of a row: what state it is in, and what changed last. */
export function StatusBadges({ row, t }: { row: ListRow; t: PortalTranslator }) {
  return <StatusTags statusKey={row.key} t={t} />
}

/** The status tags of a status key, for a row or for the side panel. */
export function StatusTags({ statusKey, t }: { statusKey: StatusKey; t: PortalTranslator }) {
  return (
    <div className={styles.badges}>
      {statusBadge(statusKey).map((badge) => {
        const Icon = STATUS_ICONS[badge.icon]
        return (
          <Badge
            key={badge.labelKey}
            tone={badge.tone}
            size="sm"
            icon={<Icon size={12} strokeWidth={2} aria-hidden="true" />}
            data-status-badge
          >
            {t(badge.labelKey)}
          </Badge>
        )
      })}
    </div>
  )
}

/** The link to a course's applicants that wait, or nothing. */
export function ApplicantsLink({
  row,
  t,
  locale,
}: { row: ListRow } & Pick<RowIntl, 't' | 'locale'>) {
  const waiting = row.course?.waitingApplicants ?? 0
  if (waiting === 0) return null
  return (
    <a
      href={localizedLink(applicantsHref({ course: row.id }), locale)}
      className={styles.applicants}
    >
      {t('lists.meta.applicants', { count: waiting })}
    </a>
  )
}

/** A row's cover, or the empty frame in its place. */
export function RowCover({ row, sizes }: { row: ListRow; sizes: string }) {
  return row.cover ? <Image src={row.cover} alt="" fill sizes={sizes} /> : null
}

/**
 * One card of the grid: the cover with the status tags on it, the item's
 * buttons at the cover's width (Open or Review, Preview, Edit), then the
 * title link and one meta line. A course with applicants that wait links to
 * them on a line of its own. A press anywhere else on the card opens the
 * side panel, or the Inbox for an item under review.
 */
export function ListRowBody({
  row,
  viewer,
  ...intl
}: {
  row: ListRow
  viewer: 'owner' | 'admin'
} & RowIntl): React.JSX.Element {
  const { t, locale } = intl
  const meta = rowMetaOf(row, viewer, intl)
  const title = row.title ?? t(untitledKeyOf(row.collection))
  const actions = itemActionsOf({
    collection: row.collection,
    id: row.id,
    key: row.key,
    viewer,
    t,
    tEdit: t('document.edit'),
    locale,
  })
  return (
    <li className={styles.row} data-glide-id={`row-${row.id}`}>
      <span className={styles.slot} data-slot>
        <RowCover row={row} sizes="(width <= 613px) 50vw, 280px" />
        <span className={styles.tags}>
          <StatusBadges row={row} t={t} />
        </span>
      </span>
      <ButtonGroup
        className={styles.cardActions}
        label={t('lists.actions.label', { title })}
        size="sm"
        items={actions}
      />
      <div className={styles.body}>
        <RowTitle row={row} viewer={viewer} t={t} locale={locale} />
        {meta.length > 0 && (
          <p className={styles.meta} data-meta>
            {meta.join(' · ')}
          </p>
        )}
        {(row.course?.waitingApplicants ?? 0) > 0 && (
          <p className={styles.meta} data-applicants>
            <ApplicantsLink row={row} t={t} locale={locale} />
          </p>
        )}
      </div>
    </li>
  )
}
