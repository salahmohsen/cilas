import Image from 'next/image'
import { useLocale, useTranslations } from 'next-intl'
import React from 'react'

import { AvatarFallback } from '@/components/arc/lib/avatar-fallback'
import { CourseSyllabus, MaterialList, syllabusOf } from '@/components/course/course-syllabus'
import { photoOf } from '@/components/person/contributors'
import { PubChevron } from '@/components/pub-chevron'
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

/** A part of the body a reader can jump to: its anchor and its `Course` heading key. */
export type CourseSection = {
  id: 'course-about' | 'course-teachers' | 'course-flow' | 'course-bibliography'
  label: 'about' | 'whoTeaches' | 'flow' | 'bibliography'
}

/** The parts `CourseBody` shows for this course, in page order ("On this page"). */
export const courseSections = (course: Course, sessions: readonly Session[]): CourseSection[] => [
  ...(course.description ? [{ id: 'course-about', label: 'about' } as const] : []),
  ...(fellowsOf(course).length || course.facilitator_note?.trim()
    ? [{ id: 'course-teachers', label: 'whoTeaches' } as const]
    : []),
  ...(syllabusOf(sessions).length ? [{ id: 'course-flow', label: 'flow' } as const] : []),
  ...(course.bibliography?.length
    ? [{ id: 'course-bibliography', label: 'bibliography' } as const]
    : []),
]

/**
 * What a course says about itself, without the page around it: the description, the content warning, who teaches with the facilitator's
 * note, the syllabus and the bibliography, in the site's hairlines and ink
 * (the `.pub-course-*` rules in public-theme.css). It has no heading of its own,
 * no apply control and no frame, so the public page and the portal both place it.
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
  // Each fellow under a hairline, a small square portrait, the name as a link
  // and the bio; the facilitator's note under a dashed rule.
  const fellowsSection =
    fellows.length || note ? (
      <section aria-labelledby="course-teachers" className="mt-14" {...pe('fellows')}>
        <h2 className="pub-course-h2" id="course-teachers">
          {t('whoTeaches')}
        </h2>
        {fellows.length ? (
          <ul className="mt-6 grid gap-8" role="list">
            {fellows.map((person) => {
              const hasBio = Boolean(textOf(person.bio).trim())
              const photo = photoOf(person)
              const href = detailPath('people', String(person.slug))
              return (
                <li className="pub-course-fellow" key={person.id}>
                  <Link aria-hidden className="pub-course-fellow-photo" href={href} tabIndex={-1}>
                    {photo ? (
                      <Image
                        alt=""
                        height={72}
                        loading="lazy"
                        sizes="72px"
                        src={photo}
                        style={focalPointStyle(
                          typeof person.photo === 'object' ? person.photo : undefined,
                        )}
                        width={72}
                      />
                    ) : (
                      <AvatarFallback seed={personAvatarSeed(person.id)} aria-hidden />
                    )}
                  </Link>
                  <div className="min-w-0">
                    <h3 className="pub-course-fellow-name" id={`fellow-${person.id}`}>
                      <Link className="group inline-flex items-center gap-1" href={href}>
                        <span className="hover-underline" dir={textDirection(person.name)}>
                          {person.name}
                        </span>
                        <PubChevron className="text-pub-secondary" />
                      </Link>
                    </h3>
                    <p className="pub-course-fellow-role">{t('fellow')}</p>
                    {hasBio ? (
                      <div className="pub-course-fellow-bio" dir="auto">
                        <RichTextField className="grid gap-3 [&_p]:m-0" data={person.bio} />
                      </div>
                    ) : null}
                  </div>
                </li>
              )
            })}
          </ul>
        ) : null}
        {note ? (
          <figure className="pub-course-fellow-note" {...pe('facilitator_note')}>
            <figcaption className="pub-course-fellow-note-label">{t('note')}</figcaption>
            <blockquote dir={noteDir} lang={noteDir === 'rtl' ? 'ar' : 'en'}>
              {note.split(/\n\s*\n/).map((p, i) => (
                <p className="whitespace-pre-line" key={i}>
                  {p}
                </p>
              ))}
            </blockquote>
          </figure>
        ) : null}
      </section>
    ) : null
  return (
    <>
      {textLanguage !== locale ? (
        <p className="pub-course-note" role="note">
          {tFallback('onlyIn', { language: tLanguage(textLanguage) })}
        </p>
      ) : null}

      {course.description ? (
        <section aria-labelledby="course-about" className="pub-course-about">
          <h2 className="pub-course-h2" id="course-about">
            {t('about')}
          </h2>
          <div dir={dir} lang={lang} {...pe('description')}>
            <RichTextField
              className="article-prose pub-course-prose mt-4"
              data={course.description}
            />
          </div>
        </section>
      ) : null}

      {course.content_warning ? (
        <p className="pub-course-note" role="note" {...pe('content_warning')}>
          <span className="font-medium">{t('contentWarning')}</span> {course.content_warning}
        </p>
      ) : null}

      {fellowsSection}

      {syllabus.length ? (
        <div className="pub-course-syllabus" id="course-flow">
          <CourseSyllabus
            variant="transparent"
            course={course}
            editable={editable}
            sessions={syllabus}
          />
        </div>
      ) : null}

      {course.bibliography?.length || editable ? (
        <section aria-labelledby="course-bibliography" className="mt-14">
          <h2 className="pub-course-h2" id="course-bibliography">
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
