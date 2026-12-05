'use server'

import config from '@payload-config'
import { createLocalReq, getPayload } from 'payload'

import { submitGapOf } from '@/lib/course-submit-check'
import { currentReader } from '@/lib/reader'

/**
 * The submit gate's Sessions message for a course the signed-in fellow can
 * read, or null when the gate would not refuse it for its sessions. It throws
 * when the course cannot be read or the check fails.
 */
export async function courseSessionGap(courseId: number): Promise<string | null> {
  const user = await currentReader()
  if (!user || !Number.isInteger(courseId)) return null
  const payload = await getPayload({ config })
  const req = await createLocalReq({ user }, payload)
  // Throws when the reader may not read the course, so the gap of another's course stays hidden.
  await payload.findByID({
    collection: 'courses',
    id: courseId,
    depth: 0,
    draft: true,
    req,
    overrideAccess: false,
    select: {},
  })
  return submitGapOf('syllabus', courseId, {}, req)
}
