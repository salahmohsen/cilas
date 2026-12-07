import { TYPE_ORDER, toneOf, type CalendarMeeting } from '@/lib/calendar'
import type { CalendarItem, CalendarTone } from '@/lib/calendar-items'
import { focalPointStyle } from '@/lib/media-image'
import { sessionAnchor, sessionCaption } from '@/lib/session-label'

/** What the legend toggles: one kind per course type and per event type. */
export const kindOf = (meeting: Pick<CalendarMeeting, 'kind' | 'type'>) =>
  `${meeting.kind}:${meeting.type}`

/** The legend name and the link label of each kind the meetings hold. */
export const publicKinds = (
  meetings: readonly Pick<CalendarMeeting, 'kind' | 'type'>[],
  words: {
    course: (type: string) => string
    event: (type: string) => string
    viewCourse: string
    viewEvent: string
  },
): Record<string, { name: string; open: string }> =>
  Object.fromEntries(
    meetings.map((m) => [
      kindOf(m),
      m.kind === 'course'
        ? { name: words.course(m.type), open: words.viewCourse }
        : { name: words.event(m.type), open: words.viewEvent },
    ]),
  )

/** How an item looks: its colour, and the bar on its start edge. */
export type ItemLook = (meeting: CalendarMeeting) => Pick<CalendarItem, 'tone' | 'edge'>

/** Each kind's colour on the public site: one ink per course type and per family of events. */
const SITE_TONES: Record<string, CalendarTone> = {
  'course:core': 'indigo',
  'course:thematic': 'vermilion',
  'course:short': 'cobalt',
  'course:lab': 'obsidian',
  'course:workshop': 'olive',
  'event:talk': 'teal',
  'event:panel': 'teal',
  'event:book_discussion': 'teal',
  'event:reading_group': 'teal',
  'event:screening': 'ochre',
  'event:performance': 'ochre',
  'event:music': 'ochre',
  'event:workshop': 'olive',
  'event:exhibition': 'plum',
  'event:open_day': 'plum',
  'event:residency': 'plum',
  'event:visit': 'plum',
}

/** The public site's look: the kind's ink, and a solid bar for a course and a double one for an event. */
export const siteLook: ItemLook = (meeting) => ({
  tone: SITE_TONES[kindOf(meeting)] ?? 'obsidian',
  edge: meeting.kind === 'course' ? 'solid' : 'double',
})

const toneLook: ItemLook = (meeting) => ({ tone: toneOf(meeting) })

/** Courses, then events; each by `TYPE_ORDER`, an unknown type last. */
const rank = ({ kind, type }: Pick<CalendarMeeting, 'kind' | 'type'>) => {
  const at = TYPE_ORDER.indexOf(type)
  return (kind === 'event' ? TYPE_ORDER.length + 1 : 0) + (at === -1 ? TYPE_ORDER.length : at)
}

/**
 * The public calendar's meetings as the calendar's items: a session or an
 * event is one item, its meetings its blocks. Its held and cancelled meetings
 * are two items, since a whole item is cancelled or not; an item with no held
 * meeting keeps its own id. Paths gain the
 * locale. Items come in legend order, courses first, so the legend keeps one
 * order from month to month. A session's links go to its row in the course's
 * syllabus. View only.
 */
export const publicItems = (
  meetings: readonly CalendarMeeting[],
  {
    locale,
    session,
    materials,
    activities,
  }: {
    locale: string
    session: (number: number) => string
    materials: (count: number) => string
    activities: (count: number) => string
  },
  look: ItemLook = toneLook,
): CalendarItem[] => {
  const items = new Map<string, CalendarItem>()
  const order = new Map<string, number>()
  // A whole cancelled session keeps its id, so its details stay open when it is cancelled or restored.
  const held = new Set(meetings.filter((m) => !m.cancelled).map((m) => m.item))
  for (const meeting of meetings) {
    const id =
      meeting.cancelled && held.has(meeting.item) ? `${meeting.item}-cancelled` : meeting.item
    const block = {
      id: meeting.key,
      date: meeting.date,
      start_time: meeting.start ?? null,
      end_time: meeting.end ?? null,
    }
    const item = items.get(id)
    if (item) {
      item.blocks.push(block)
      continue
    }
    order.set(id, rank(meeting))
    const href = meeting.href
      ? `/${locale}${meeting.href}${meeting.sessionId ? `#${sessionAnchor(meeting.sessionId)}` : ''}`
      : undefined
    const content = [
      meeting.materials ? materials(meeting.materials) : '',
      meeting.activities ? activities(meeting.activities) : '',
    ].filter(Boolean)
    items.set(id, {
      id,
      ...(meeting.sessionId ? { sessionId: meeting.sessionId } : {}),
      ...(meeting.courseId ? { parentId: String(meeting.courseId) } : {}),
      kind: kindOf(meeting),
      title: meeting.title,
      ...look(meeting),
      cancelled: Boolean(meeting.cancelled),
      readOnly: true,
      version: '',
      ...(meeting.session
        ? { caption: sessionCaption(session(meeting.session), meeting.sessionTitle) }
        : {}),
      ...(meeting.place ? { place: meeting.place } : {}),
      ...(href ? { href } : {}),
      ...(href && content.length ? { more: { label: content.join(' · '), href } } : {}),
      ...(meeting.cover
        ? {
            image: {
              url: meeting.cover.url,
              alt: meeting.cover.alt,
              position: focalPointStyle(meeting.cover).objectPosition,
            },
          }
        : {}),
      blocks: [block],
    })
  }
  return [...items.values()].toSorted((a, b) => order.get(a.id)! - order.get(b.id)!)
}

export const mergePublicEditItems = (
  editable: CalendarItem[],
  feed: CalendarItem[],
): CalendarItem[] => {
  const sessions = new Set(editable.flatMap((item) => item.sessionId ?? []))
  return [
    ...editable,
    ...feed.filter((item) => item.cancelled || !item.sessionId || !sessions.has(item.sessionId)),
  ]
}
