import { useFormatter, useLocale, useTranslations } from 'next-intl'
import type { ReactNode } from 'react'

import type { BridgeYear, ProgrammeCourse } from '@/api/programmes.api'
import { ArticleToc } from '@/components/article/reading-tools'
import { CourseRail } from '@/components/course/course-rail'
import { RegisterBar } from '@/components/course/RegisterBar'
import { COVER_SIZES, CoverImage } from '@/components/cover-image'
import { PersonRows, type PersonRow } from '@/components/person/person-rows'
import { PubChevron } from '@/components/pub-chevron'
import { RefreshRouteOnSave } from '@/components/RefreshRouteOnSave'
import { ShareBar } from '@/components/share-bar'
import { courseTypeKey } from '@/fields/course-type'
import { Link } from '@/i18n/navigation'
import { splitBody } from '@/lib/article-body'
import { bridgeYearOf, publicNote } from '@/lib/bridge-years'
import { CAIRO, cairoNoon } from '@/lib/cairo-day'
import { directionOf, lineOf } from '@/lib/course-language'
import { localDigits, numberingSystemOf } from '@/lib/digits'
import { listSeparator } from '@/lib/locale-format'
import { newTab } from '@/lib/new-tab'
import { BRIDGE_APPLY_PATH, BRIDGE_PATH, bridgeYearPath, detailPath } from '@/lib/paths'
import { contributionLabel, formatAmount } from '@/lib/pricing'
import { registrationStatus } from '@/lib/registration'
import type { Cycle } from '@/payload-types'

/** The Apply buttons the phone's bottom bar waits to scroll away: the header's and the rail's. */
const APPLY_IDS = ['bridge-apply-header', 'bridge-apply-wide']
/** The courses' anchor, the last entry of "On this page". */
const COURSES_ID = 'bridge-courses'
/** The overview, whose headings take the ids "On this page" links to. */
const OVERVIEW_ID = 'bridge-overview'

/**
 * One Bridge year, in the course page's anatomy: a header band (breadcrumb,
 * title, lead, Apply and the year's facts, once), the years as tabs, then the
 * overview and the courses semester by semester beside a dashed rail with
 * "On this page", who can apply, sharing and registration. The current year
 * says how to join; a past one is a record.
 *
 * `overview` and `requirements` are the year's rich text, already rendered.
 */
export function BridgeYearPage({
  year,
  years,
  current,
  overview,
  requirements,
  email,
  preview = false,
}: {
  year: BridgeYear
  /** The years with something to show, latest first (`listBridgeYears`). */
  years: ReadonlyArray<{ slug: string; title: string }>
  current: boolean
  overview: ReactNode
  requirements: ReactNode
  /** The institute's info address, the share bar's mail recipient. */
  email?: string | null
  preview?: boolean
}) {
  const { programme, cover, semesters } = year
  const t = useTranslations('Bridge')
  const tc = useTranslations('Course')
  const tf = useTranslations('Study.filters')
  const tStudy = useTranslations('Study')
  const ts = useTranslations('Share')
  const ta = useTranslations('Apply')
  const format = useFormatter()
  const locale = useLocale()

  const day = (iso: string, month: 'short' | 'long' = 'short') =>
    format.dateTime(cairoNoon(iso), {
      day: 'numeric',
      month,
      year: 'numeric',
      timeZone: CAIRO,
      numberingSystem: numberingSystemOf(locale),
    })
  const cycleName = (cycle: Cycle) =>
    `${tf(`seasons.${cycle.season}`)} ${localDigits(cycle.start_year, locale)}`
  const yearLabel = (slug: string) => {
    const parsed = bridgeYearOf(slug)
    if (!parsed) return { span: slug, place: null }
    return {
      span: localDigits(parsed.span.replace('-', '–'), locale),
      place: parsed.place === 'alexandria' ? t('alexandria') : parsed.place,
    }
  }

  const registration = programme.registration
  const open = current && registrationStatus(registration) === 'open'
  const viaForm = registration?.method === 'form' && Boolean(registration.form)
  const formPath = `/${locale}${BRIDGE_APPLY_PATH}`
  const applyUrl = !open ? null : viaForm ? formPath : (registration?.url ?? null)
  const price = contributionLabel(programme.pricing, { locale })
  const plan = programme.pricing?.payment_plans?.[0]
  const instalments = plan?.installments ?? []

  const fees = price ? (
    <>
      <span className="block">{price}</span>
      {plan && instalments.length > 1 ? (
        <span className="block">
          {t('plan', {
            label: plan.label,
            count: instalments.length,
            amount: formatAmount(instalments[0]!.amount, locale),
          })}
        </span>
      ) : null}
      {programme.pricing?.note ? (
        <span className="block" dir="auto">
          {programme.pricing.note}
        </span>
      ) : null}
      {programme.pricing?.need_based_deductions ? (
        <span className="block">{t('needBased')}</span>
      ) : null}
    </>
  ) : null
  const classes = publicNote(programme.schedule_note)
  const facts: Array<{ key: string; label: string; value: ReactNode }> = [
    ...(programme.weekly_hours
      ? [
          {
            key: 'commitment',
            label: t('commitment'),
            value: t('hours', { count: programme.weekly_hours }),
          },
        ]
      : []),
    ...(classes
      ? [{ key: 'classes', label: t('schedule'), value: <span dir="auto">{classes}</span> }]
      : []),
    ...(fees ? [{ key: 'fees', label: t('fees'), value: fees }] : []),
  ]

  const { sections, sectionTag } = splitBody(overview ? programme.overview : null)
  const courseRows = semesterRows(semesters, {
    cycleName,
    href: (c) => detailPath('courses', c.slug, locale),
    type: (c) => tf(courseTypeKey(c.type)),
    when: (c) => (c.firstDay ? day(c.firstDay) : null),
    fellows: (names) => names.join(listSeparator(locale)),
  })
  const toc = [...sections, ...(courseRows.length ? [{ id: COURSES_ID, title: t('courses') }] : [])]

  // Requirements left empty in Arabic fall back to the English text: hold it in its own language.
  const requirementsLang =
    programme.requirements && directionOf(lineOf(programme.requirements)) === 'ltr' ? 'en' : 'ar'
  const requirementsBlock = (id: string, className?: string) =>
    requirements ? (
      <section aria-labelledby={id} className={className}>
        <h2 className="pub-course-rail-heading" id={id}>
          {t('requirements')}
        </h2>
        <div
          className="pub-course-fine grid gap-2"
          dir={requirementsLang === 'en' ? 'ltr' : 'rtl'}
          lang={requirementsLang}
        >
          {requirements}
        </div>
      </section>
    ) : null

  const sharePath = `/${locale}${current ? BRIDGE_PATH : bridgeYearPath(programme.slug ?? '')}`
  const share = (
    <ShareBar email={email} label={t('share')} path={sharePath} title={programme.title} />
  )

  const applyLink = (wide: boolean, id?: string) =>
    applyUrl ? (
      <a
        className={wide ? 'pub-button pub-course-apply' : 'pub-button'}
        data-apply-primary
        data-size="lg"
        href={applyUrl}
        id={id}
        {...newTab(applyUrl)}
      >
        {tc('apply')}
        <PubChevron />
      </a>
    ) : null
  const deadline =
    open && registration?.deadline ? (
      <p className="pub-course-fine">
        {tc('applyBy', { date: day(registration.deadline.slice(0, 10), 'long') })}
      </p>
    ) : null

  const place = yearLabel(programme.slug ?? '').place

  return (
    <div className={applyUrl ? 'pub-course max-lg:pb-20' : 'pub-course'}>
      {preview ? <RefreshRouteOnSave /> : null}
      {applyUrl ? (
        <div className="lg:hidden">
          <RegisterBar
            applyLabel={tc('apply')}
            applyUrl={applyUrl}
            price={price}
            primaryIds={APPLY_IDS}
            status={tc('open')}
            tone="public"
            variant="bar"
          />
        </div>
      ) : null}
      <article aria-labelledby="bridge-title">
        <header className="pub-course-band pub-course-pad">
          <nav aria-label={tc('breadcrumb')}>
            <ol className="pub-course-crumbs" role="list">
              <li>
                <Link href="/study">{tStudy('title')}</Link>
              </li>
              <li aria-hidden>/</li>
              {current ? (
                <li aria-current="page" className="text-pub-ink">
                  {t('metaTitle')}
                </li>
              ) : (
                <>
                  <li>
                    <Link href={BRIDGE_PATH}>{t('metaTitle')}</Link>
                  </li>
                  <li aria-hidden>/</li>
                  <li aria-current="page" className="text-pub-ink tabular-nums">
                    {yearLabel(programme.slug ?? '').span}
                    {place ? ` ${place}` : ''}
                  </li>
                </>
              )}
            </ol>
          </nav>
          <h1 className="pub-course-title" dir="auto" id="bridge-title">
            {programme.title}
          </h1>
          {programme.tagline ? (
            <p className="pub-course-lead" dir="auto">
              {programme.tagline}
            </p>
          ) : null}
          <div className="pub-course-actions">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              {applyUrl ? (
                <>
                  {applyLink(false, 'bridge-apply-header')}
                  {price ? <span className="pub-course-fine tabular-nums">{price}</span> : null}
                  {deadline}
                </>
              ) : (
                <p className="pub-course-status">{current ? tc('closed') : t('pastYear')}</p>
              )}
            </div>
            {facts.length ? (
              <dl className="pub-course-facts">
                {facts.map(({ key, label, value }) => (
                  <div key={key}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </div>
        </header>

        {years.length > 1 ? (
          <div className="pub-study-bar pub-article-bar border-b border-pub-rule">
            <nav aria-label={t('years')} className="pub-article-tabs">
              {years.map((y, i) => {
                const label = yearLabel(y.slug)
                return (
                  <Link
                    aria-current={y.slug === programme.slug ? 'page' : undefined}
                    className="tabular-nums"
                    href={i === 0 ? BRIDGE_PATH : bridgeYearPath(y.slug)}
                    key={y.slug}
                  >
                    {label.span}
                    {label.place ? <span className="pub-bridge-place">{label.place}</span> : null}
                  </Link>
                )
              })}
            </nav>
          </div>
        ) : null}

        <div className="pub-course-split">
          <div className="pub-course-main pub-course-pad">
            {cover?.url ? (
              <CoverImage
                alt={cover.alt ?? ''}
                className="pub-course-cover"
                focal={cover}
                height={cover.height || 600}
                preload
                sizes={COVER_SIZES}
                src={cover.url}
                width={cover.width || 800}
              />
            ) : null}
            {overview ? (
              <div className="pub-course-measure pub-bridge-overview" id={OVERVIEW_ID}>
                {overview}
              </div>
            ) : null}

            {courseRows.length ? (
              <section
                aria-labelledby={`${COURSES_ID}-heading`}
                className="pub-bridge-courses"
                id={COURSES_ID}
              >
                <h2 className="pub-course-h2" id={`${COURSES_ID}-heading`}>
                  {t('courses')}
                </h2>
                <div className="pub-person-works">
                  {courseRows.map(({ id, name, rows }) => (
                    <section
                      aria-labelledby={`bridge-semester-${id}`}
                      className="pub-person-section"
                      data-expanded=""
                      key={id}
                    >
                      <h3 className="pub-bridge-semester" id={`bridge-semester-${id}`}>
                        {name}
                      </h3>
                      <PersonRows action={tf('viewCourse')} rows={rows} />
                    </section>
                  ))}
                </div>
              </section>
            ) : null}

            <div className="pub-course-measure lg:hidden">
              {requirementsBlock('bridge-requirements', 'pub-course-aside-block')}
              <section aria-labelledby="bridge-share" className="pub-course-aside-block">
                <h2 className="pub-course-rail-heading" id="bridge-share">
                  {ts('heading')}
                </h2>
                <div className="pub-course-share">{share}</div>
              </section>
            </div>
          </div>

          <aside aria-label={tc('onThisPage')} className="pub-course-rail max-lg:hidden">
            <CourseRail>
              {toc.length >= 2 ? (
                <div>
                  <ArticleToc
                    container={OVERVIEW_ID}
                    heading={tc('onThisPage')}
                    sectionTag={sectionTag}
                    sections={toc}
                  />
                </div>
              ) : null}
              {requirementsBlock('bridge-requirements-wide')}
              <section aria-labelledby="bridge-share-wide">
                <h2 className="pub-course-rail-heading" id="bridge-share-wide">
                  {ts('heading')}
                </h2>
                <div className="pub-course-share">{share}</div>
              </section>
              {current ? (
                <section aria-labelledby="bridge-registration" id="bridge-apply-wide">
                  <h2 className="pub-course-rail-heading" id="bridge-registration">
                    {tc('registration')}
                  </h2>
                  <div className="grid gap-1">
                    <p className="pub-course-status" data-open={open || undefined}>
                      {open ? tc('open') : tc('closed')}
                    </p>
                    {price ? <p className="pub-course-fine tabular-nums">{price}</p> : null}
                    {deadline}
                    {applyUrl ? (
                      <div className="mt-5">{applyLink(true)}</div>
                    ) : viaForm ? (
                      // Once registration has closed, the form's page still shows the questions.
                      <a className="pub-course-fine mt-3 underline" href={formPath}>
                        {ta('questions')}
                      </a>
                    ) : null}
                  </div>
                </section>
              ) : null}
            </CourseRail>
          </aside>
        </div>
      </article>
    </div>
  )
}

/** A semester's courses as rows, each course once in the year, in the order they start. */
const semesterRows = (
  semesters: BridgeYear['semesters'],
  label: {
    cycleName: (cycle: Cycle) => string
    href: (course: ProgrammeCourse) => string
    type: (course: ProgrammeCourse) => string
    /** The first class's day, when the course has one. */
    when: (course: ProgrammeCourse) => string | null
    fellows: (names: string[]) => string
  },
) => {
  const seen = new Set<number>()
  return semesters.flatMap(({ cycle, parts }) => {
    const courses = parts
      .flatMap((part) => part.courses)
      .filter((c) => !seen.has(c.id) && seen.add(c.id))
      .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.title.localeCompare(b.title))
    if (!courses.length) return []
    const rows = courses.map((c): PersonRow => {
      const when = label.when(c)
      // A real first day leads the row, and the type moves to the end; without one, the type leads.
      return {
        id: String(c.id),
        href: label.href(c),
        title: c.title,
        when: when ?? label.type(c),
        dateTime: when && c.firstDay ? c.firstDay : undefined,
        kind: c.fellows.length ? label.fellows(c.fellows) : undefined,
        aside: when ? label.type(c) : undefined,
        image: c.image ?? undefined,
      }
    })
    return [{ id: cycle.id, name: label.cycleName(cycle), rows }]
  })
}
