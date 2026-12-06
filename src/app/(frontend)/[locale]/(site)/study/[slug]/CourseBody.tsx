import Image from 'next/image'
import { ArrowRight, MessageSquareText } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import React from 'react'

import { AvatarFallback } from '@/components/arc/lib/avatar-fallback'
import { InViewTitle } from '@/components/arc/in-view-title/in-view-title'
import { POSTER_COLORS } from '@/components/arc/lib/poster-colors'
import { CourseSyllabus, MaterialList, syllabusOf } from '@/components/course/course-syllabus'
import { photoOf } from '@/components/person/contributors'
import { RichTextField } from '@/components/RichTextField'
import { Link } from '@/i18n/navigation'
import { personAvatarSeed } from '@/lib/avatar'
import { fellowsOf, languageOf, textOf } from '@/lib/course-language'
import { editableIn } from '@/lib/editable'
import { richTextHasContent } from '@/lib/rich-text-content'
import { focalPointStyle } from '@/lib/media-image'
import { detailPath } from '@/lib/paths'
import { textDirection } from '@/lib/text-direction'
import type { Course, Session } from '@/payload-types'

/**
 * What a course says about itself, without the page around it: the epigraph,
 * the description, the content warning, who teaches with the facilitator's
 * note, the syllabus and the bibliography. It has no heading of its own, no
 * apply control and no frame, so the public page and the portal both place it.
 */
export const CourseBody: React.FC<{
  course: Course
  /** Its sessions, in any order (`api/sessions.api.ts`). */
  sessions: readonly Session[]
  /** In the admin's live preview: mark fields for the visual editor. */
  editable?: boolean
}> = ({ course, sessions, editable = false }) => {
  const pe = editableIn(editable)
  const t = useTranslations('Course')
  const tFallback = useTranslations('Fallback')
  const tLanguage = useTranslations('Language')
  const locale = useLocale()
  const fellows = fellowsOf(course)
  const { dir, lang } = languageOf(course)
  const textLanguage = richTextHasContent(course.description)
    ? languageOf({ title: '', description: course.description }).lang
    : lang
  const syllabus = syllabusOf(sessions)

  const note = course.facilitator_note?.trim()
  const noteDir = note ? textDirection(note) : 'ltr'
  const noteHead = (
    <span className="fellow-card-hazard-head">
      <span className="fellow-card-hazard-icon">
        <MessageSquareText aria-hidden size={18} strokeWidth={1.75} />
      </span>
      <span className="fellow-card-hazard-label">{t('note')}</span>
    </span>
  )
  const noteQuote = note ? (
    <blockquote className="fellow-card-quote" dir={noteDir} lang={noteDir === 'rtl' ? 'ar' : 'en'}>
      {note.split(/\n\s*\n/).map((p, i) => (
        <p className="whitespace-pre-line" key={i}>
          {p}
        </p>
      ))}
    </blockquote>
  ) : null
  const noteInCard = fellows.length === 1
  const cardColors = (index: number) =>
    ({ '--poster-color': POSTER_COLORS[index % POSTER_COLORS.length] }) as React.CSSProperties
  const fellowsSection =
    fellows.length || note ? (
      <section aria-labelledby="course-teachers" className="mt-12" {...pe('fellows')}>
        <h2 className="course-heading" id="course-teachers">
          {t('whoTeaches')}
        </h2>
        {fellows.length ? (
          <ul className="fellow-cards">
            {fellows.map((person, index) => {
              const hasBio = Boolean(textOf(person.bio).trim())
              const photo = photoOf(person)
              return (
                <li className="fellow-card-frame" key={person.id}>
                  {/* The registration poster's look: ink rules, paper cells and
                      one palette colour per card (docs/content-driven-card-layouts.md). */}
                  <article
                    aria-labelledby={`fellow-${person.id}`}
                    className="fellow-card"
                    style={cardColors(index)}
                  >
                    <div className="fellow-card-body">
                      <Link
                        aria-hidden
                        className="fellow-card-photo"
                        href={detailPath('people', String(person.slug))}
                        tabIndex={-1}
                      >
                        {photo ? (
                          <Image
                            width={
                              typeof person.photo === 'object' ? person.photo?.width || 800 : 800
                            }
                            height={
                              typeof person.photo === 'object' ? person.photo?.height || 600 : 600
                            }
                            sizes="auto, (min-width: 72rem) 18rem, (min-width: 64rem) calc(100vw - 28.5rem), (min-width: 48rem) 18rem, calc(100vw - 2rem)"
                            alt=""
                            loading="lazy"
                            src={photo}
                            style={focalPointStyle(
                              typeof person.photo === 'object' ? person.photo : undefined,
                            )}
                          />
                        ) : (
                          <AvatarFallback seed={personAvatarSeed(person.id)} aria-hidden />
                        )}
                      </Link>
                      <div className="fellow-card-main">
                        <div className="fellow-card-panel">
                          <Link
                            className="fellow-card-name-link"
                            href={detailPath('people', String(person.slug))}
                          >
                            <div className="fellow-card-name" dir={textDirection(person.name)}>
                              <InViewTitle
                                as="h3"
                                inheritColor
                                id={`fellow-${person.id}`}
                                once={false}
                                text={person.name}
                                variant="line"
                              />
                            </div>
                            <ArrowRight
                              aria-hidden
                              className="fellow-card-arrow"
                              size={20}
                              strokeWidth={1.75}
                            />
                          </Link>
                        </div>
                        {hasBio ? (
                          <div className="fellow-card-bio" dir="auto">
                            <RichTextField className="grid gap-3 [&_p]:m-0" data={person.bio} />
                          </div>
                        ) : null}
                      </div>
                    </div>
                    {note && noteInCard ? (
                      <figure className="fellow-card-note" {...pe('facilitator_note')}>
                        <figcaption className="fellow-card-hazard">{noteHead}</figcaption>
                        {noteQuote}
                      </figure>
                    ) : null}
                  </article>
                </li>
              )
            })}
          </ul>
        ) : null}
        {note && !noteInCard ? (
          <div className="fellow-card-frame mt-4">
            <figure
              className="fellow-card fellow-card-note"
              style={cardColors(fellows.length)}
              {...pe('facilitator_note')}
            >
              <figcaption className="fellow-card-hazard">{noteHead}</figcaption>
              {noteQuote}
            </figure>
          </div>
        ) : null}
      </section>
    ) : null
  return (
    <>
      {textLanguage !== locale ? (
        <p className="mt-10 border-s-2 border-foreground ps-4 text-sm" role="note">
          {tFallback('onlyIn', { language: tLanguage(textLanguage) })}
        </p>
      ) : null}

      {course.epigraph ? (
        <div className="article-prose mt-10" {...pe('epigraph')}>
          <blockquote>
            <p dir="auto">{course.epigraph}</p>
          </blockquote>
        </div>
      ) : null}

      {course.description ? (
        <section aria-labelledby="course-about" className="mt-10">
          <h2 className="course-heading" id="course-about">
            {t('about')}
          </h2>
          <div dir={dir} lang={lang} {...pe('description')}>
            <RichTextField className="article-prose mt-4" data={course.description} />
          </div>
        </section>
      ) : null}

      {course.content_warning ? (
        <p
          className="mt-6 border-s-2 border-foreground ps-4 text-sm"
          role="note"
          {...pe('content_warning')}
        >
          <span className="font-medium">{t('contentWarning')}</span> {course.content_warning}
        </p>
      ) : null}

      {fellowsSection}

      {syllabus.length ? (
        <div className="mt-12">
          <CourseSyllabus
            variant="transparent"
            course={course}
            editable={editable}
            sessions={syllabus}
          />
        </div>
      ) : null}

      {course.bibliography?.length || editable ? (
        <section aria-labelledby="course-bibliography" className="mt-12">
          <h2 className="course-heading" id="course-bibliography">
            {t('bibliography')}
          </h2>
          <div className="mt-4">
            <MaterialList items={course.bibliography ?? []} path="bibliography" pe={pe} />
          </div>
        </section>
      ) : null}
    </>
  )
}
