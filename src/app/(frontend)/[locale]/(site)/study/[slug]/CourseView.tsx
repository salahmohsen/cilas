import Image from 'next/image'
import { CoverImage } from '@/components/cover-image'
import { listSeparator } from '@/lib/locale-format'
import { detailPath } from '@/lib/paths'
import { isRelation as isObject } from '@/lib/relation'
import { useFormatter, useLocale, useTranslations } from 'next-intl'
import React from 'react'

import { formatTime, formatTimeRange, toMinutes } from '@/components/calendar/ui/calendar-time'
import { AIInstructions } from '@/components/ai-instructions'
import { AvatarFallback } from '@/components/arc/lib/avatar-fallback'
import { MATERIAL_ORDER, syllabusOf } from '@/components/course/course-syllabus'
import { CourseRail } from '@/components/course/course-rail'
import { CourseToc } from '@/components/course/course-toc'
import { fellowsOf, languageOf } from '@/lib/course-language'
import { CourseBody, courseSections } from '@/components/course/course-body'
import { EditorFields, labelOf } from '@/components/editor-fields'
import { PeopleLinks, photoOf } from '@/components/person/contributors'
import { PubChevron } from '@/components/pub-chevron'
import { RisoTile, TYPE_INKS } from '@/components/riso-tile'
import { ShareBar } from '@/components/share-bar'
import { StudyWithAI } from '@/components/study-with-ai'
import { Link } from '@/i18n/navigation'
import { personAvatarSeed } from '@/lib/avatar'
import type { Season } from '@/lib/cycle'
import { localDigits, numberingSystemOf, timeDir } from '@/lib/digits'
import { editableIn } from '@/lib/editable'
import { focalPointStyle } from '@/lib/media-image'
import { contributionLabel } from '@/lib/pricing'
import { courseRegistration } from '@/lib/registration'
import { firstDay, summary } from '@/lib/meetings'
import { weekdayName } from '@/lib/meeting-text'
import { textDirection } from '@/lib/text-direction'
import { courseTypeKey } from '@/fields/course-type'
import type { Course, Media, Place, Session } from '@/payload-types'

import { RegisterBar } from '@/components/course/RegisterBar'
import { newTab } from '@/lib/new-tab'

/** A course in the same cycle, as the end of the page lists it. */
export type RelatedCourse = {
  id: number
  slug: string
  title: string
  type: Course['course_type']
  fellows: string[]
  image?: { url: string; alt: string; focalX?: number | null; focalY?: number | null }
}

/** How many courses of the cycle the end of the page shows. */
const RELATED_SHOWN = 3

/** The cover's width: the two-thirds column from 1024px (772px in the 1280px frame), the padded column below it. */
const COVER_SIZES =
  '(min-width: 80rem) 48.25rem, (min-width: 64rem) calc(66.67vw - 5rem), (min-width: 48rem) calc(100vw - 6rem), calc(100vw - 3rem)'

/** The Apply buttons the phone's bottom bar waits to scroll away: the header's and the rail's. */
const APPLY_IDS = ['course-apply-header', 'course-apply-wide']

/**
 * One course, in laravel.com's event and post anatomy: a header band
 * (breadcrumb, title, lead, Apply and every fact, once), then the text in two
 * thirds beside a dashed rail with "On this page", who teaches, sharing, AI
 * and applying; then the other courses of its cycle.
 *
 * Knows nothing about the admin, live preview or draft mode — it renders the
 * course it is given, so the public page and the live-preview iframe share it.
 */
export const CourseView: React.FC<{
  course: Course
  /** Its sessions, in any order (`api/sessions.api.ts`). */
  sessions: readonly Session[]
  related?: RelatedCourse[]
  /** In the admin's live preview: mark fields for the visual editor. */
  editable?: boolean
  /** The institute's info address (Site settings), the share bar's mail recipient. */
  email?: string | null
  /** The site's "Study with AI" switch. */
  showAi: boolean
}> = ({ course, sessions, related = [], editable = false, email, showAi }) => {
  const pe = editableIn(editable)
  const t = useTranslations('Course')
  const tf = useTranslations('Study.filters')
  const tStudy = useTranslations('Study')
  const ts = useTranslations('Share')
  const tArticle = useTranslations('Article')
  const format = useFormatter()
  const locale = useLocale()

  const cover =
    isObject<Media>(course.cover_image) && course.cover_image.url ? course.cover_image : null
  const cycle = isObject<NonNullable<Course['cycle']> & object>(course.cycle) ? course.cycle : null
  const place = cycle && isObject<Place>(cycle.place) ? cycle.place : null
  const season = (cycle?.season ?? null) as Season | null
  const cycleLabel = cycle
    ? [
        `${tf(`seasons.${season}`)} ${localDigits(cycle.start_year, locale)}`,
        place?.city ?? place?.name,
      ]
        .filter(Boolean)
        .join(listSeparator(locale))
    : null
  const cycleHref = cycle && season ? `/study?season=${season}&year=${cycle.start_year}` : null
  const type = course.course_type.toLowerCase()
  const fellows = fellowsOf(course)
  const { dir, lang } = languageOf(course)
  const sections = courseSections(course, sessions)

  const syllabus = syllabusOf(sessions)
  const meetings = syllabus.flatMap((s) => s.meetings)
  const starts = firstDay(meetings)
  const when = summary(meetings)
  const registration = courseRegistration(course, cycle)
  const price = contributionLabel(registration.price, { locale })
  const open = registration.status === 'open'
  const { method, formId: siteForm, url } = registration
  const applyUrl = !open
    ? null
    : method === 'form'
      ? siteForm
        ? detailPath('courses', String(course.slug), locale, 'apply')
        : null
      : url

  /** "Tue 3 Mar". Days are Cairo calendar days, so format them in UTC. */
  const dayLabel = (day: string, weekday: 'short' | 'long' = 'short'): string =>
    format.dateTime(new Date(`${day}T00:00:00Z`), {
      weekday,
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
      numberingSystem: numberingSystemOf(locale),
    })

  const allMaterials = [
    ...sessions.flatMap((s) => s.bibliography ?? []),
    ...(course.bibliography ?? []),
  ]
  const counts = MATERIAL_ORDER.map((type) => ({
    type,
    count: allMaterials.filter((m) => m.type === type).length,
  })).filter((c) => c.count > 0)
  const comma = listSeparator(locale)

  // The weekly times; none when the course does not meet at the same times every week.
  const slots =
    when?.kind === 'weekly'
      ? when.times.map((time) => ({
          day: weekdayName(time.weekday, locale),
          time: time.start_time
            ? time.end_time
              ? formatTimeRange(toMinutes(time.start_time), toMinutes(time.end_time), locale)
              : formatTime(toMinutes(time.start_time), locale)
            : null,
        }))
      : []

  const facts: Array<{ key: string; label: string; value: React.ReactNode; path: string }> = [
    ...(cycleLabel ? [{ key: 'cycle', label: t('cycle'), value: cycleLabel, path: 'cycle' }] : []),
    ...(fellows.length
      ? [
          {
            key: 'fellows',
            label: t('taughtBy'),
            path: 'fellows',
            value: <PeopleLinks and={tArticle('and')} people={fellows} />,
          },
        ]
      : []),
    ...(starts
      ? [{ key: 'starts', label: t('starts'), path: 'syllabus', value: dayLabel(starts, 'long') }]
      : []),
    ...(slots.length
      ? [
          {
            key: 'meets',
            label: t('meets'),
            path: 'syllabus',
            // A slot a line; the time held in its digits' direction, so it never reads backwards.
            value: slots.map(({ day, time }) => (
              <span className="block" key={`${day}${time}`}>
                {day}
                {time ? (
                  <>
                    {comma}
                    <span className="whitespace-nowrap tabular-nums" dir={timeDir(locale)}>
                      {time}
                    </span>
                  </>
                ) : null}
              </span>
            )),
          },
        ]
      : []),
    ...(sessions.length
      ? [
          {
            key: 'length',
            label: t('length'),
            path: 'syllabus',
            value: t('sessions', { count: sessions.length }),
          },
        ]
      : []),
    ...(course.location?.length
      ? [
          {
            key: 'format',
            label: t('format'),
            path: 'location',
            value: course.location.map((l) => tf(`formats.${l.toLowerCase()}`)).join(' / '),
          },
        ]
      : []),
    ...(course.teaching_languages?.length || course.language_note
      ? [
          {
            key: 'language',
            label: t('language'),
            path: course.language_note ? 'language_note' : 'teaching_languages',
            value:
              course.language_note ||
              course.teaching_languages!.map((l) => tf(`languages.${l}`)).join(' / '),
          },
        ]
      : []),
  ]

  // The count of readings by kind, a quiet line under who teaches (wide) or in the summary under the cover (phone).
  const materialsLine = counts.length ? (
    <p className="pub-course-fine tabular-nums" {...pe('syllabus')}>
      {counts.map(({ type, count }) => t(`materialCounts.${type}`, { count })).join(comma)}
    </p>
  ) : null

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
        {t('apply')}
        <PubChevron />
      </a>
    ) : null

  // Status, contribution, deadline; on the rail, the full-width Apply under them.
  const registrationBlock = (button: boolean) => (
    <div className="grid gap-1" {...pe('registration')}>
      <p className="pub-course-status" data-open={open || undefined}>
        {open ? t('open') : t('closed')}
      </p>
      {price ? <p className="pub-course-fine tabular-nums">{price}</p> : null}
      {open && registration.deadline ? (
        <p className="pub-course-fine">
          {t('applyBy', { date: dayLabel(registration.deadline, 'long') })}
        </p>
      ) : null}
      {button ? <div className="mt-5">{applyLink(true)}</div> : null}
    </div>
  )

  const coursePath = detailPath('courses', String(course.slug), locale)
  const share = (
    <ShareBar label={ts('course')} path={coursePath} title={course.title} email={email} />
  )
  const ai = <StudyWithAI kind="course" path={coursePath} />

  return (
    <div
      className={applyUrl ? 'pub-course max-lg:pb-20' : 'pub-course'}
      data-header="post"
      {...pe.scope({ collection: 'courses', id: course.id })}
    >
      {applyUrl ? (
        <div className="lg:hidden">
          <RegisterBar
            primaryIds={APPLY_IDS}
            applyLabel={t('apply')}
            applyUrl={applyUrl}
            price={price}
            status={t('open')}
            tone="public"
            variant="bar"
          />
        </div>
      ) : null}
      <article aria-labelledby="course-title">
        {editable ? (
          <div className="pub-course-pad pt-8">
            <EditorFields
              pe={pe}
              fields={[
                { label: 'Visibility', path: 'tier', value: course.tier },
                { label: 'Slug', path: 'slug', value: course.slug },
                {
                  label: 'Registration',
                  path: 'registration',
                  value: course.registration?.method ?? 'From its cycle',
                },
                {
                  label: 'Deadline',
                  path: 'registration.deadline',
                  value: course.registration?.deadline?.slice(0, 10),
                },
                {
                  label: 'Syllabus tentative',
                  path: 'syllabus_tentative',
                  value: course.syllabus_tentative ? 'Yes' : 'No',
                },
                {
                  label: 'Teaching languages',
                  path: 'teaching_languages',
                  value: course.teaching_languages?.join(', '),
                },
                { label: 'SEO title', path: 'meta.title', value: course.meta?.title },
                {
                  label: 'SEO description',
                  path: 'meta.description',
                  value: course.meta?.description,
                },
                { label: 'SEO image', path: 'meta.image', value: labelOf(course.meta?.image) },
              ]}
            />
          </div>
        ) : null}

        <header className="pub-course-band pub-course-pad">
          <nav aria-label={t('breadcrumb')}>
            <ol className="pub-course-crumbs" role="list">
              <li>
                <Link href="/study">{tStudy('title')}</Link>
              </li>
              <li aria-hidden>/</li>
              <li {...pe('course_type')}>
                <Link className="text-pub-ink" href={`/study?type=${type}`}>
                  {t(`backTo.${type}`)}
                </Link>
              </li>
            </ol>
          </nav>
          <div className="pub-course-head">
            <h1
              className="pub-course-title"
              dir={dir}
              id="course-title"
              lang={lang}
              {...pe('title')}
            >
              {course.title}
            </h1>
            {course.subtitle ? (
              <p className="pub-course-lead" dir="auto" {...pe('subtitle')}>
                {course.subtitle}
              </p>
            ) : null}
            {/* The facts first, as laravel's meta row; the Apply group at its inline end. */}
            <div className="pub-course-actions">
              {facts.length ? (
                <dl className="pub-course-facts">
                  {facts.map(({ key, label, value, path }) => (
                    <div key={key} {...pe(path)}>
                      <dt>{label}</dt>
                      <dd>
                        {key === 'cycle' && cycleHref ? (
                          <Link href={cycleHref}>{value}</Link>
                        ) : (
                          value
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : null}
              <div
                className="pub-course-register-group flex flex-wrap items-center gap-x-4 gap-y-2"
                {...pe('registration')}
              >
                {applyUrl ? (
                  <>
                    {applyLink(false, 'course-apply-header')}
                    {price ? <span className="pub-course-fine tabular-nums">{price}</span> : null}
                  </>
                ) : (
                  <p className="pub-course-status">{t('closed')}</p>
                )}
              </div>
            </div>
          </div>
        </header>

        <div className="pub-course-split">
          <div className="pub-course-main pub-course-pad">
            {cover?.url ? (
              <CoverImage
                preload
                sizes={COVER_SIZES}
                alt={cover.alt ?? ''}
                className="pub-course-cover"
                width={cover.width || 800}
                height={cover.height || 600}
                focal={cover}
                src={cover.url}
                {...pe('cover_image')}
              />
            ) : null}
            <div className="pub-course-measure">
              <div className="pub-course-summary">
                {registrationBlock(false)}
                {materialsLine}
              </div>

              <CourseBody course={course} sessions={sessions} editable={editable} />

              <section aria-labelledby="course-share" className="pub-course-aside-block lg:hidden">
                <h2 className="pub-course-rail-heading" id="course-share">
                  {ts('course')}
                </h2>
                <div className="pub-course-share">{share}</div>
              </section>
              {showAi ? (
                <section aria-labelledby="course-ai" className="pub-course-aside-block lg:hidden">
                  <h2 className="pub-course-rail-heading flex items-center gap-1.5" id="course-ai">
                    {ts('aiHeading')}
                    <AIInstructions />
                  </h2>
                  <div className="pub-course-ai">{ai}</div>
                </section>
              ) : null}
            </div>
          </div>

          <aside aria-label={t('onThisPage')} className="pub-course-rail max-lg:hidden">
            <CourseRail>
              {sections.length >= 2 ? (
                <div>
                  <CourseToc
                    heading={t('onThisPage')}
                    sections={sections.map(({ id, label }) => ({ id, label: t(label) }))}
                  />
                </div>
              ) : null}
              {fellows.length ? (
                <section aria-labelledby="course-taught-by" {...pe('fellows')}>
                  <h2 className="pub-course-rail-heading" id="course-taught-by">
                    {t('taughtBy')}
                  </h2>
                  <ul className="grid gap-4" role="list">
                    {fellows.map((person) => {
                      const photo = photoOf(person)
                      const href = detailPath('people', String(person.slug))
                      return (
                        <li className="pub-course-person" key={person.id}>
                          <span aria-hidden className="pub-course-avatar">
                            {photo ? (
                              <Image
                                alt=""
                                height={40}
                                sizes="40px"
                                src={photo}
                                style={focalPointStyle(
                                  typeof person.photo === 'object' ? person.photo : undefined,
                                )}
                                width={40}
                              />
                            ) : (
                              <AvatarFallback seed={personAvatarSeed(person.id)} />
                            )}
                          </span>
                          <span className="min-w-0">
                            <Link className="pub-course-person-name" href={href}>
                              <span className="hover-underline" dir={textDirection(person.name)}>
                                {person.name}
                              </span>
                            </Link>
                            <span className="pub-course-person-role">{t('fellow')}</span>
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                  {materialsLine ? <div className="mt-4">{materialsLine}</div> : null}
                </section>
              ) : materialsLine ? (
                <div>{materialsLine}</div>
              ) : null}
              <section aria-labelledby="course-share-wide">
                <h2 className="pub-course-rail-heading" id="course-share-wide">
                  {ts('course')}
                </h2>
                <div className="pub-course-share">{share}</div>
              </section>
              {showAi ? (
                <section aria-labelledby="course-ai-wide">
                  <h2
                    className="pub-course-rail-heading flex items-center gap-1.5"
                    id="course-ai-wide"
                  >
                    {ts('aiHeading')}
                    <AIInstructions />
                  </h2>
                  <div className="pub-course-ai">{ai}</div>
                </section>
              ) : null}
              <section aria-labelledby="course-registration" id="course-apply-wide">
                <h2 className="pub-course-rail-heading" id="course-registration">
                  {t('registration')}
                </h2>
                {registrationBlock(true)}
              </section>
            </CourseRail>
          </aside>
        </div>
      </article>

      {related.length && cycleLabel ? (
        <section aria-labelledby="course-related" className="pub-course-related">
          <div className="pub-course-related-head pub-course-pad">
            <h2 className="pub-course-h2" id="course-related">
              {t('alsoIn', { cycle: cycleLabel })}
            </h2>
            {related.length > RELATED_SHOWN && cycleHref ? (
              <Link
                className="group inline-flex items-center gap-1 text-(length:--pub-text-sm)/5 font-medium text-pub-ink"
                href={cycleHref}
              >
                <span className="hover-underline">
                  {t('allInCycle', { count: related.length + 1 })}
                </span>
                <PubChevron className="text-pub-secondary" />
              </Link>
            ) : null}
          </div>
          <div className="overflow-hidden border-t border-pub-rule">
            <ul className="pub-course-cards" role="list">
              {related.slice(0, RELATED_SHOWN).map((r) => (
                <li className="pub-course-card" key={r.id}>
                  <Link
                    className="group flex h-full flex-col focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pub-ink"
                    href={detailPath('courses', String(r.slug))}
                  >
                    <span aria-hidden className="pub-course-card-media">
                      {r.image ? (
                        <Image
                          alt=""
                          className="object-cover"
                          fill
                          sizes="(min-width: 80rem) 426px, (min-width: 48rem) 50vw, 100vw"
                          src={r.image.url}
                          style={focalPointStyle(r.image)}
                        />
                      ) : (
                        <RisoTile
                          ink={TYPE_INKS[r.type.toLowerCase()] ?? 'cobalt'}
                          label={tf(courseTypeKey(r.type))}
                        />
                      )}
                    </span>
                    <span className="pub-course-card-body">
                      <span className="font-mono text-(length:--pub-text-xs)/5 text-pub-muted">
                        {tf(courseTypeKey(r.type))}
                      </span>
                      <span className="pub-course-card-title group-hover:underline">
                        <bdi>{r.title}</bdi>
                      </span>
                      {r.fellows.length ? (
                        <span className="text-(length:--pub-text-sm)/5 text-pub-muted">
                          {r.fellows.join(comma)}
                        </span>
                      ) : null}
                      <span className="mt-auto inline-flex items-center gap-1 pt-6 text-(length:--pub-text-sm)/5 font-medium text-pub-ink">
                        <span className="hover-underline">{tf('viewCourse')}</span>
                        <PubChevron className="text-pub-secondary" />
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}
    </div>
  )
}
