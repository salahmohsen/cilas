import { describe, expect, it } from 'vitest'

import { sessionLink } from './session-link'

const rooms = { courses: [{ space: { course: 7 }, href: '/en/tower/course/studio' }] }
const room = (value: unknown) => value as Parameters<typeof sessionLink>[1]

describe('sessionLink', () => {
  it('opens the room when the reader has one', () => {
    expect(
      sessionLink({ courseId: 7, kind: 'course', href: '/study/studio' }, room(rooms), 'en'),
    ).toEqual({ href: '/en/tower/course/studio', opens: 'room' })
  })

  it('falls back to the course page on the site when the rooms could not be read', () => {
    expect(sessionLink({ courseId: 7, kind: 'course', href: '/study/studio' }, null, 'en')).toEqual(
      { href: '/en/study/studio', opens: 'course' },
    )
  })

  it('falls back to the course page when the reader has no room for that course', () => {
    expect(
      sessionLink({ courseId: 8, kind: 'course', href: '/study/other' }, room(rooms), 'ar'),
    ).toEqual({ href: '/ar/study/other', opens: 'course' })
  })

  it('opens an event on its page', () => {
    expect(sessionLink({ kind: 'event', href: '/events/talk' }, room(rooms), 'en')).toEqual({
      href: '/en/events/talk',
      opens: 'event',
    })
  })

  it('gives nothing to open when there is no room and no public page', () => {
    expect(sessionLink({ courseId: 8, kind: 'course', href: null }, room(rooms), 'en')).toBeNull()
    expect(sessionLink({ courseId: 8, kind: 'course', href: null }, null, 'en')).toBeNull()
  })
})
