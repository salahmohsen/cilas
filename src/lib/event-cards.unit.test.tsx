import { within } from '@testing-library/react'
import { JSDOM } from 'jsdom'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { EventCards } from '@/components/events/event-cards'
import { byYear, toEventCard } from '@/lib/event-cards'
import type { Event } from '@/payload-types'

import { mockNetwork } from '../../testing/msw-node.test-utils'

mockNetwork()

const now = new Date('2026-10-28T12:00:00Z')
const event: Event = {
  id: 1,
  title: 'A public gathering',
  slug: 'public-gathering',
  tier: 'public',
  event_type: 'talk',
  createdAt: '',
  updatedAt: '',
  schedule: {
    start_date: '2026-11-04',
    weeks: 1,
    slots: [{ weekday: 'wed', start_time: '19:00', end_time: '20:00' }],
  },
}
const words = { type: (type: string) => `type:${type}`, dateSoon: 'Soon', online: 'Online' }
const card = (data: Event, locale = 'en') => toEventCard(data, { now, locale, words })
const render = (data: Event) =>
  new JSDOM(renderToStaticMarkup(<EventCards action="View event" cards={[card(data)]} />)).window
    .document.body

describe('event cards', () => {
  it('shows the same time for a single screening without an agenda as for a legacy timed event', () => {
    const single = card({
      ...event,
      agenda: [],
      schedule: {
        mode: 'single',
        start_date: '2026-11-04',
        start_time: '19:00',
        end_time: '20:00',
      },
    })
    expect(single.timeLabel).toBe(card(event).timeLabel)
    expect(single.dateLabel).toBe('Nov 4, 2026')
    expect(single.timeLabel).toBe('7 – 8 PM')
  })

  it('writes Arabic dates and times in Arabic-Indic digits', () => {
    const arabic = card(event, 'ar')
    expect(arabic.dateLabel).toMatch(/٤/)
    expect(arabic.timeLabel).toMatch(/٧/)
    expect(arabic.href).toBe('/ar/events/public-gathering')
  })

  it('names the venue, or Online for an event held only online', () => {
    expect(card({ ...event, external_venue: { name: 'Guest venue' } }).place).toBe('Guest venue')
    expect(card({ ...event, online_url: 'https://example.com/meeting' }).place).toBe('Online')
    expect(card({ ...event, online_url: 'javascript:alert(1)' }).place).toBeUndefined()
  })

  it('quotes the subtitle, else the description', () => {
    const description = {
      root: {
        type: 'root',
        version: 1,
        children: [
          {
            type: 'paragraph',
            version: 1,
            children: [{ type: 'text', version: 1, text: 'What happens there.' }],
          },
        ],
      },
    } as unknown as Event['description']
    expect(card({ ...event, description, subtitle: 'An evening of films' }).excerpt).toBe(
      'An evening of films',
    )
    expect(card({ ...event, description, subtitle: ' ' }).excerpt).toBe('What happens there.')
  })

  it('labels undated and past events', () => {
    const undated = card({ ...event, schedule: {} })
    expect(undated.status).toBe('undated')
    expect(undated.dateLabel).toBe('Soon')
    expect(card({ ...event, schedule: { start_date: '2026-10-01' } }).status).toBe('past')
  })

  it('prints a risograph tile without a cover, and frames a cover on its focal point', () => {
    const tile = render(event)
    expect(within(tile).queryByRole('img')).toBeNull()
    expect(tile.querySelector('[data-ink="cobalt"]')).not.toBeNull()
    expect(within(tile).getByRole('link').getAttribute('href')).toBe('/en/events/public-gathering')
    expect(within(tile).getByRole('link').textContent).toContain('Nov 4, 2026')
    expect(tile.querySelector('time')?.getAttribute('datetime')).toBe('2026-11-04')
    const photo = render({
      ...event,
      cover_image: {
        id: 1,
        alt: 'Event cover',
        createdAt: '',
        updatedAt: '',
        url: '/assets/images/original.webp',
        focalX: 0,
        focalY: 85,
      },
    })
    expect(photo.querySelector<HTMLImageElement>('img')?.style.objectPosition).toBe('0% 85%')
  })

  it('groups the past by year, keeping the given order', () => {
    const years = byYear(
      [
        { ...event, id: 1, schedule: { start_date: '2014-01-06' } },
        { ...event, id: 2, schedule: { start_date: '2013-11-05' } },
        { ...event, id: 3, schedule: { start_date: '2013-06-08' } },
      ].map((e) => card(e)),
    )
    expect(years.map(({ year, cards }) => [year, cards.map((c) => c.id)])).toEqual([
      ['2014', [1]],
      ['2013', [2, 3]],
    ])
  })
})
