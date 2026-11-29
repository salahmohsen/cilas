import { describe, expect, it } from 'vitest'

import type { CalendarMeeting } from '@/lib/calendar'

import { upcomingGroup } from './upcoming'

const upcoming = (meetings: CalendarMeeting[], now: Date) => upcomingGroup(meetings, now, 'en')?.[0]

const meeting = (key: string, date: string, start?: string, cancelled?: true) =>
  ({ key, title: key, date, start, cancelled }) as CalendarMeeting

const timed = (title: string, start?: string, end?: string, date = '2034-01-11') =>
  ({ key: title, title, date, start, end }) as CalendarMeeting

const cairo1800 = new Date('2034-01-10T16:00:00Z')

describe('upcoming', () => {
  it('skips a session that started earlier today and takes the next one', () => {
    const found = upcoming(
      [meeting('earlier', '2034-01-10', '09:00'), meeting('tomorrow', '2034-01-11', '09:00')],
      cairo1800,
    )
    expect(found?.key).toBe('tomorrow')
  })

  it('takes a session that starts at the instant, and one later today', () => {
    expect(upcoming([meeting('now', '2034-01-10', '18:00')], cairo1800)?.key).toBe('now')
    expect(upcoming([meeting('later', '2034-01-10', '19:30')], cairo1800)?.key).toBe('later')
    expect(upcoming([meeting('a minute ago', '2034-01-10', '17:59')], cairo1800)).toBeUndefined()
  })

  it('skips a cancelled session', () => {
    const found = upcoming(
      [meeting('off', '2034-01-10', '19:00', true), meeting('on', '2034-01-12', '19:00')],
      cairo1800,
    )
    expect(found?.key).toBe('on')
  })

  it('holds a session with no start time for its whole Cairo day', () => {
    expect(upcoming([meeting('all day', '2034-01-10')], cairo1800)?.key).toBe('all day')
    expect(upcoming([meeting('yesterday', '2034-01-09')], cairo1800)).toBeUndefined()
  })

  it('reads the day in Cairo, not in UTC', () => {
    const late = new Date('2034-01-10T22:30:00Z')
    const found = upcoming(
      [meeting('past', '2034-01-10', '23:30'), meeting('next', '2034-01-11', '10:00')],
      late,
    )
    expect(found?.key).toBe('next')
  })

  it('gives nothing for no meeting', () => {
    expect(upcoming([], cairo1800)).toBeUndefined()
  })
})

describe('the meetings at the same time as the next one', () => {
  const group = (meetings: CalendarMeeting[]) =>
    upcomingGroup(meetings, cairo1800, 'en')?.map(({ key }) => key)

  it('takes every meeting that overlaps the next one, by start and then title', () => {
    expect(
      group([
        timed('Weaving', '18:00', '20:00'),
        timed('Studio', '19:59', '21:00'),
        timed('After', '20:00', '22:00'),
      ]),
    ).toEqual(['Weaving', 'Studio'])
  })

  it('measures against the meeting it shows first when two share the next start', () => {
    expect(
      group([
        timed('Weaving', '18:00', '20:00'),
        timed('Archive', '18:00', '19:00'),
        timed('Studio', '19:59', '21:00'),
      ]),
    ).toEqual(['Archive', 'Weaving'])
  })

  it('measures against the next meeting, not against one that overlaps it', () => {
    expect(
      group([
        timed('Next', '18:00', '19:00'),
        timed('Long', '18:30', '22:00'),
        timed('Later', '20:00', '21:00'),
      ]),
    ).toEqual(['Next', 'Long'])
  })

  it('groups a meeting with no end time only on the same start', () => {
    expect(
      group([timed('Open', '18:00'), timed('Same', '18:00', '19:00'), timed('Inside', '18:30')]),
    ).toEqual(['Open', 'Same'])
    expect(group([timed('Long', '18:00', '22:00'), timed('Open', '19:00')])).toEqual(['Long'])
    expect(group([timed('All day'), timed('Also all day'), timed('Evening', '19:00')])).toEqual([
      'All day',
      'Also all day',
    ])
  })

  it('leaves out another day, a cancelled meeting and one that has started', () => {
    expect(
      group([
        timed('Started', '17:00', '20:00', '2034-01-10'),
        timed('Tonight', '19:00', '21:00', '2034-01-10'),
        { ...timed('Off', '19:00', '21:00', '2034-01-10'), cancelled: true },
        timed('Tomorrow', '19:00', '21:00'),
      ]),
    ).toEqual(['Tonight'])
  })
})
