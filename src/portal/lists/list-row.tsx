import Image from 'next/image'
import type { getFormatter, getTranslations } from 'next-intl/server'

import { Badge } from '@/components/arc/badge/badge'
import { courseTypeKey } from '@/fields/course-type'
import type { Locale } from '@/i18n/routing'
import { localDigits, numberingSystemOf } from '@/lib/digits'
import { applicantsHref, documentHref, localizedLink } from '@/lib/document-href'
import { nextAction, statusBadge, waitsOn } from '@/lib/review-status'

import styles from './lists.module.css'
import type { ListCollection } from './groups'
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
  [courseTypeOf(course, intl), courseCycleOf(course, intl), courseHeldOf(course, intl)].filter(
    present,
  )

/** The facts a row shows under its title: when, tier, owners and waiting time for an article; type, cycle and sessions for a course. */
/** The words for a row with no title yet. */
export const untitledKeyOf = (collection: ListCollection) =>
  collection === 'articles' ? 'lists.untitledArticle' : 'lists.untitledCourse'

export const rowMetaOf = (row: ListRow, viewer: 'owner' | 'admin', intl: RowIntl): string[] =>
  row.course ? courseMeta(row.course, intl) : articleMeta(row, viewer, intl)

/** Where a row's title goes: the document's portal page, for this viewer. */
const rowHref = (row: ListRow, viewer: 'owner' | 'admin', locale: Locale) =>
  localizedLink(
    documentHref({
      collection: row.collection,
      id: row.id,
      viewer,
      waiting: waitsOn(row.key) === 'admin',
    }),
    locale,
  )

/** A row's title link. A plain click opens the side panel (`ListPanel`); the link still goes to the page. */
export function RowTitle({
  row,
  viewer,
  t,
  locale,
}: { row: ListRow; viewer: 'owner' | 'admin' } & Pick<RowIntl, 't' | 'locale'>) {
  return (
    <a href={rowHref(row, viewer, locale)} className={styles.title} data-open-id={row.id}>
      <span className={styles.titleText}>
        <bdi>{row.title ?? t(untitledKeyOf(row.collection))}</bdi>
      </span>
    </a>
  )
}

/** The status badges of a row: what state it is in, and what changed last. */
export function StatusBadges({ row, t }: { row: ListRow; t: PortalTranslator }) {
  return (
    <div className={styles.badges}>
      {statusBadge(row.key).map((badge) => {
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

/**
 * One row of a portal list (a card in the grid): the cover slot, the title link, the meta
 * line, the badges and, when the row waits on the viewer or the owner has
 * a line, the next action. A course with applicants that wait links to
 * them on a line of its own, so the grid's one-line meta never hides it. A course row has no Participants link
 * (its page ships later).
 */
export function ListRowBody({
  row,
  viewer,
  view,
  ...intl
}: {
  row: ListRow
  viewer: 'owner' | 'admin'
  view: 'list' | 'grid'
} & RowIntl): React.JSX.Element {
  const { t, locale } = intl
  const meta = rowMetaOf(row, viewer, intl)
  const next = nextAction(row.key, viewer)
  const waiting = row.course?.waitingApplicants ?? 0
  return (
    <li className={styles.row} data-glide-id={`row-${row.id}`}>
      <span className={styles.slot} data-slot>
        {row.cover && (
          <Image
            src={row.cover}
            alt=""
            fill
            sizes={view === 'grid' ? '(width <= 613px) 100vw, 320px' : '40px'}
          />
        )}
      </span>
      <div className={styles.body}>
        <RowTitle row={row} viewer={viewer} t={t} locale={locale} />
        {meta.length > 0 && (
          <p className={styles.meta} data-meta>
            {meta.join(' · ')}
          </p>
        )}
        {waiting > 0 && (
          <p className={styles.meta} data-applicants>
            <ApplicantsLink row={row} t={t} locale={locale} />
          </p>
        )}
        <StatusBadges row={row} t={t} />
        {next && (
          <p className={styles.next} data-next-action>
            {t(next.labelKey)}
          </p>
        )}
      </div>
    </li>
  )
}
