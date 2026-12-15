import { useTranslations } from 'next-intl'
import { Fragment, type ReactNode } from 'react'

import { ArticleToc } from '@/components/article/reading-tools'
import { CourseRail } from '@/components/course/course-rail'
import { RichTextField } from '@/components/RichTextField'
import { Link } from '@/i18n/navigation'
import { FORM_SECTION_HEADINGS, formSections } from '@/forms/form-sections'
import { plainOf } from '@/lib/schema'
import type { Form } from '@/payload-types'

/**
 * An application page in the course page's anatomy: a band with the trail,
 * the title and whether applications are open, then the form in two thirds
 * beside a dashed rail that sums up the application. A phone reads the rail's
 * notes above the form. Once the form is sent, only its confirmation shows;
 * the title stays for screen readers as the page's one h1.
 */
export function ApplyShell({
  crumbs,
  title,
  description,
  open,
  status,
  about,
  notes,
  questions,
  fields,
  children,
}: {
  /** The trail from Study to the course or programme; "Apply" follows as this page. */
  crumbs: ReadonlyArray<{ label: string; href: string }>
  title: string
  /** The form's own description, shown under the title. */
  description?: Form['description']
  open: boolean
  /** Whether applications are open, and until when. */
  status: string
  /** The course or programme applied to, and the link text that leads back to it. */
  about: { title: string; href: string; back: string }
  notes?: ReactNode
  /** How many questions the form asks; unset when chosen courses add their own. */
  questions?: number
  /** The form's blocks: the headings in its messages make the rail's "On this page". */
  fields?: Form['fields']
  /** The form, drawn inside `.pub-form`. */
  children: ReactNode
}) {
  const t = useTranslations('Apply')
  const tc = useTranslations('Course')
  const tf = useTranslations('Forms')
  const ta = useTranslations('Article')
  const sections = formSections(fields)

  const summary = (prefix: string) => (
    <section aria-labelledby={`${prefix}-summary`}>
      <h2 className="pub-course-rail-heading" id={`${prefix}-summary`}>
        {t('thisApplication')}
      </h2>
      <p className="text-(length:--pub-text-sm)/5 font-medium text-pub-ink">
        <Link className="hover-underline" dir="auto" href={about.href}>
          {about.title}
        </Link>
      </p>
      <p className="pub-course-status mt-3" data-open={open || undefined}>
        {status}
      </p>
      {questions ? (
        <p className="mt-2 font-mono text-(length:--pub-text-xs)/5 text-pub-muted tabular-nums">
          {t('questionCount', { count: questions })}
        </p>
      ) : null}
    </section>
  )
  const notesBlock = (prefix: string) =>
    notes ? (
      <section aria-labelledby={`${prefix}-notes`}>
        <h2 className="pub-course-rail-heading" id={`${prefix}-notes`}>
          {t('notes')}
        </h2>
        <div className="pub-course-fine grid gap-3">{notes}</div>
      </section>
    ) : null

  return (
    <div className="pub-course pub-apply">
      <article aria-labelledby="apply-title">
        <header className="pub-course-band pub-course-pad">
          <nav aria-label={tc('breadcrumb')}>
            <ol className="pub-course-crumbs" role="list">
              {crumbs.map((crumb) => (
                <Fragment key={crumb.href}>
                  <li>
                    <Link dir="auto" href={crumb.href}>
                      {crumb.label}
                    </Link>
                  </li>
                  <li aria-hidden>/</li>
                </Fragment>
              ))}
              <li aria-current="page" className="text-pub-ink">
                {t('apply')}
              </li>
            </ol>
          </nav>
          <h1 className="pub-apply-title" dir="auto" id="apply-title">
            {title}
          </h1>
          {plainOf(description) ? (
            <RichTextField className="pub-course-lead" data={description} plain />
          ) : null}
          <div className="pub-course-actions">
            <p className="pub-course-status" data-open={open || undefined}>
              {status}
            </p>
          </div>
        </header>

        <div className="pub-course-split">
          <div className="pub-course-main pub-course-pad">
            {notes || questions ? (
              <div className="pub-apply-before mb-10 grid gap-8 border-b border-dashed border-pub-rule pb-8 lg:hidden">
                {notesBlock('apply-narrow')}
                {questions ? (
                  <p className="font-mono text-(length:--pub-text-xs)/5 text-pub-muted tabular-nums">
                    {t('questionCount', { count: questions })}
                  </p>
                ) : null}
              </div>
            ) : null}
            <div className="pub-form" id="apply-form">
              {children}
            </div>
          </div>
          <aside aria-label={t('thisApplication')} className="pub-course-rail max-lg:hidden">
            <CourseRail>
              {summary('apply-wide')}
              {notesBlock('apply-wide')}
              {sections.length ? (
                <ArticleToc
                  container="apply-form"
                  heading={ta('onThisPage')}
                  headings={FORM_SECTION_HEADINGS}
                  sections={sections}
                />
              ) : null}
              <div className="grid gap-3">
                {open ? <p className="pub-course-fine">{tf('draft')}</p> : null}
                <p className="pub-course-fine">
                  <Link className="underline underline-offset-4" href={about.href}>
                    {about.back}
                  </Link>
                </p>
              </div>
            </CourseRail>
          </aside>
        </div>
      </article>
    </div>
  )
}
