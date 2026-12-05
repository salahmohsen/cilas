import { notFound } from 'next/navigation'
import type { AdminViewServerProps } from 'payload'

import { env } from '@/env'
import { mayPreviewSessionReview } from '@/lib/session-review-gate'

import { adminLanguage, ArcAdminView } from '../arc-admin-view'
import { calendarAdminProps } from '../calendar-admin-props'
import { PreviewGallery } from './preview-gallery'

/**
 * Admin → /session-review-preview: the dashboard screens of a finished course's
 * session changes, on sample data. No link leads to it.
 */
export function SessionReviewPreviewView(view: AdminViewServerProps) {
  if (!mayPreviewSessionReview(view.user ?? null, env.PORTAL_SESSION_REVIEW_PREVIEW)) notFound()
  const props = calendarAdminProps(view.initPageResult.req)
  return (
    <ArcAdminView
      view={view}
      language={adminLanguage(view.initPageResult.req)}
      title={props.language === 'ar' ? 'مراجعة جلسات المساقات المنتهية' : 'Finished course review'}
      allowed
    >
      <PreviewGallery {...props} />
    </ArcAdminView>
  )
}
