import { Button } from '@payloadcms/ui'
import { redirect } from 'next/navigation'
import type { AdminViewServerProps, FieldServerComponent } from 'payload'

import { applicantViewer } from '@/forms/applicants'

import { portalApplicantsHref } from './applicants-redirect'
import { adminLanguage } from './arc-admin-view'

/** Applicants are reviewed in the portal. The admin address stays for stored links. */
export function ApplicantsView(view: AdminViewServerProps): never {
  redirect(portalApplicantsHref(adminLanguage(view.initPageResult.req), view.searchParams))
}

export const CourseApplicants: FieldServerComponent = async ({ data, req }) => {
  if (!data.id) return null
  const viewer = applicantViewer(req.user)
  if (!viewer) return null
  const course = await req.payload.findByID({
    collection: 'courses',
    id: Number(data.id),
    depth: 0,
    overrideAccess: true,
  })
  if (
    viewer.kind === 'fellow' &&
    !course.fellows?.some((f) => (typeof f === 'number' ? f : f.id) === viewer.person)
  )
    return null
  const { totalDocs } = await req.payload.count({
    collection: 'form-submissions',
    where: { 'choices.course': { equals: course.id } },
    overrideAccess: true,
  })
  const language = adminLanguage(req)
  return (
    <div className="sidebar-action">
      {/* An anchor: the portal has its own root layout. */}
      <Button
        buttonStyle="secondary"
        el="anchor"
        margin={false}
        size="medium"
        url={portalApplicantsHref(language, { course: String(course.id) })}
      >
        {language === 'ar' ? 'المتقدّمون' : 'Applicants'} ({totalDocs})
      </Button>
    </div>
  )
}
