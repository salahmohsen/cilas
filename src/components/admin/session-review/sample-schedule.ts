/**
 * The schedule actions of a sample finished course, in memory, for the preview
 * admin view and the tests. The course is a public CILAS course; the dates and
 * changes are invented. Nothing here reaches the server.
 */
import type { ScheduleActions } from '@/components/space/schedule-actions'
import type { CalendarItem, CalendarPending, ScheduleReview } from '@/lib/calendar-items'
import { addDays } from '@/lib/cairo-day'
import type { SessionEdit } from '@/lib/session-edit'

export type SampleState = ScheduleReview['state']

const TITLES: [en: string, ar: string][] = [
  ['Why do we translate?', 'لماذا نترجم؟'],
  ['Meaning and context', 'المعنى والسياق'],
  ['Writing in Arabic', 'الكتابة باللغة العربية'],
  ['Feminist translation', 'الترجمة النسوية'],
  ['Kinds of content', 'الأنواع المختلفة للمحتوى'],
  ['Translating children’s literature', 'ترجمة أدب الأطفال'],
  ['Translating the humanities', 'ترجمة العلوم الإنسانية'],
  ['The translator’s note', 'حاشية المترجم'],
  ['Reading drafts together', 'نقرأ المسودات معًا'],
  [
    'Closing session: what we could not translate, and why it stayed in the margin',
    'الجلسة الختامية: ما لم نستطع ترجمته، ولماذا بقي في الهامش',
  ],
]

/** What waits in the `waiting` state: a moved session, a delete and a materials change. */
const WAITING: Record<string, CalendarPending> = { '8': 'change', '9': 'removal', '10': 'change' }

/** Ten weekly Tuesdays that ended more than 14 days before the sample's today. */
const sessions = (locale: string): CalendarItem[] =>
  TITLES.map(([en, ar], index) => {
    const id = String(index + 1)
    return {
      id,
      kind: 'session',
      title: locale === 'ar' ? ar : en,
      tone: 'yellow',
      cancelled: index === 5,
      version: 'sample',
      blocks: [
        {
          id: `m${id}`,
          date: addDays('2026-09-15', index * 7),
          start_time: '18:00',
          end_time: '20:00',
        },
      ],
    }
  })

const requestOf = (locale: string): CalendarItem[] =>
  sessions(locale).map((item) => (WAITING[item.id] ? { ...item, pending: WAITING[item.id] } : item))

export function sampleSchedule(state: SampleState, requestHref: string) {
  /** Sessions changed in this visit, over the sample ones, per content language. */
  const edits = new Map<string, Partial<CalendarItem>>()
  /** Saved titles, per item and then per content language. */
  const titles = new Map<string, Record<string, string>>()
  const added: CalendarItem[] = []
  /** Sessions an admin deleted. A fellow's delete only waits, so its session stays. */
  const removed = new Set<string>()
  const withdrawn = new Set<string>()
  let everything = false
  const reviewer = state !== 'admin'
  let made = 0

  const items = (locale: string): CalendarItem[] => {
    const live = sessions(locale)
    const asked = state === 'waiting' && !everything ? requestOf(locale) : live
    return [...asked.map((item, index) => (withdrawn.has(item.id) ? live[index]! : item)), ...added]
      .filter((item) => !removed.has(item.id))
      .map((item) => {
        const title = titles.get(item.id)?.[locale]
        return { ...item, ...edits.get(item.id), ...(title === undefined ? {} : { title }) }
      })
  }
  const review = (): ScheduleReview => {
    if (!reviewer) return { state: 'admin', href: requestHref }
    return { state: items('en').some((item) => item.pending) ? 'waiting' : 'finished' }
  }

  const actions: ScheduleActions = {
    loadCalendarItems: async (_parent, locale = 'en') => ({
      ok: true,
      items: items(locale),
      canEdit: true,
      review: review(),
    }),
    loadSessionEdit: async (id, locale = 'en') => {
      const item = items(locale).find((candidate) => candidate.id === id)
      if (!item) return { ok: false, error: 'not-found' }
      const values: SessionEdit = {
        title: item.title,
        description: '',
        cancelled: item.cancelled,
        bibliography: [],
        activities: [],
        meetings: item.blocks.map((block) => ({
          id: block.id,
          date: block.date,
          start_time: block.start_time ?? '',
          end_time: block.end_time ?? '',
        })),
      }
      return { ok: true, values, version: item.version }
    },
    saveScheduleEdits: async ({ calendar, details }, locale = 'en') => {
      const before = items(locale)
      // An admin's own save goes live; a fellow's waits.
      const pending = (kind: CalendarPending) => (reviewer ? { pending: kind } : {})
      const edit = (id: string, more: Partial<CalendarItem>) => {
        withdrawn.delete(id)
        edits.set(id, { ...edits.get(id), ...more })
      }
      for (const change of calendar?.changes ?? []) {
        if (change.op === 'create-item') {
          added.push({
            id: `new:${++made}`,
            kind: 'session',
            title: locale === 'ar' ? 'جلسة جديدة' : 'New session',
            tone: 'yellow',
            cancelled: false,
            version: 'sample',
            blocks: change.blocks.map(({ blockId, ...block }) => ({ id: blockId, ...block })),
            ...pending('change'),
          })
          continue
        }
        const item = items(locale).find((candidate) => candidate.id === change.itemId)
        if (!item) continue
        const rest = item.blocks.filter((block) => block.id !== change.blockId)
        const blocks =
          change.op === 'delete-block'
            ? rest
            : [
                ...rest,
                {
                  id: change.blockId,
                  date: change.date,
                  start_time: change.start_time,
                  end_time: change.end_time,
                },
              ]
        edit(item.id, { blocks, ...pending('change') })
      }
      for (const detail of details) {
        if (detail.op === 'delete') {
          if (reviewer) edit(detail.id, pending('removal'))
          else removed.add(detail.id)
        } else {
          titles.set(detail.id, { ...titles.get(detail.id), [locale]: detail.values.title })
          edit(detail.id, { cancelled: detail.values.cancelled, ...pending('change') })
        }
      }
      const after = items(locale)
      return { ok: true, items: after, before, after, held: reviewer }
    },
    scheduleOffers: async () => [],
    publishOffer: async () => ({ status: 'ok' }),
    loadSessionView: async () => Promise.reject(new Error('The sample has no session page')),
    publicCalendarLinks: async () => Promise.reject(new Error('The sample has no public links')),
  }

  /** Takes back one waiting change, or all of them. */
  const withdraw = async (itemId: string | null) => {
    if (itemId === null) {
      everything = true
      edits.clear()
      titles.clear()
      added.length = 0
      return
    }
    withdrawn.add(itemId)
    edits.delete(itemId)
    titles.delete(itemId)
    const at = added.findIndex((item) => item.id === itemId)
    if (at >= 0) added.splice(at, 1)
  }

  return { actions, withdraw }
}
