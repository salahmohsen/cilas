import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { calendarContext } from '@/lib/calendar-context'
import { canEditCourseSessions, shownCourse } from '@/lib/calendar-sources'
import config from '@/payload.config'
import type { User } from '@/payload-types'

import { createTracker } from '../../testing/payload.fixture'
import { calendarWorld, type CalendarWorld } from '../../testing/portal-calendar.fixture'
import { holdSpacesMode } from '../../testing/portal.fixture'

let payload: Payload
const { track, cleanup } = createTracker()
let world: CalendarWorld
let spaces: Awaited<ReturnType<typeof holdSpacesMode>> | undefined

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  spaces = await holdSpacesMode(payload)
  await spaces.set('on')
  world = await calendarWorld(payload, track)
})

afterAll(async () => {
  try {
    await cleanup(payload)
  } finally {
    await spaces?.release()
    await payload.destroy()
  }
})

const contextOf = async (id: number) =>
  calendarContext(
    (await payload.findByID({ collection: 'users', id, depth: 0, overrideAccess: true })) as User,
    'en',
  )

describe('canEditCourseSessions on a published Owner-tier course', () => {
  it('answers no for an enrolled student, who may not read the course', async () => {
    const student = await contextOf(world.accounts.student.id)
    await expect(shownCourse(student, String(world.owner.id))).rejects.toThrow()
    await expect(canEditCourseSessions(student, String(world.owner.id))).resolves.toBe(false)
  })

  it('answers yes for the course’s fellow', async () => {
    const fellow = await contextOf(world.teacher2.id)
    await expect(canEditCourseSessions(fellow, String(world.owner.id))).resolves.toBe(true)
  })
})
