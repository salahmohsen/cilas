import type { Locale } from '@/i18n/routing'
import type { CalendarBlock, CalendarItem } from '@/lib/calendar-items'
import { addDays } from '@/lib/cairo-day'
import { scheduleChanges } from '@/lib/schedule-changes'
import { SAMPLE_DASHBOARD_PATH } from '@/lib/session-review-paths'
import type { ContentLang } from '@/lib/thread-parts'

import type {
  InboxData,
  SessionRequest,
  SessionRequestEntry,
  SessionsRow,
  SessionTextChange,
} from './types'

const HOUR = 3_600_000

const block = (id: string, date: string, start = '18:00', end = '20:00') =>
  ({ id, date, start_time: start, end_time: end }) satisfies CalendarBlock

const item = (id: string, title: string, blocks: CalendarBlock[], cancelled = false) =>
  ({
    id,
    kind: 'session',
    title,
    tone: 'yellow',
    cancelled,
    version: 'sample',
    blocks,
  }) satisfies CalendarItem

const entry = (
  key: string,
  before: CalendarItem | null,
  after: CalendarItem | null,
  more: { texts?: SessionTextChange[]; conflict?: SessionRequestEntry['conflict'] } = {},
) =>
  ({
    key,
    title: (after ?? before)!.title,
    op: !before ? 'create' : !after ? 'delete' : 'update',
    meetings: scheduleChanges(before ? [before] : [], after ? [after] : [], ''),
    texts: more.texts ?? [],
    ...(more.conflict ? { conflict: more.conflict } : {}),
  }) satisfies SessionRequestEntry

const change = (
  field: SessionTextChange['field'],
  lang: ContentLang,
  before: string[],
  after: string[],
) => ({ field, lang, before, after }) satisfies SessionTextChange

const materialities = (p: (en: string, ar: string) => string) => {
  const first = p('Empire I: what is empire to us?', 'الإمبراطورية ١: ما الإمبراطورية بالنسبة لنا؟')
  const matter = p(
    'Materialities II: STS and the material tout-monde',
    'الماديات ٢: دراسات العلم والتكنولوجيا والعالم الكلي المادي',
  )
  const archive = p('Thinking from the archive', 'التفكير من الأرشيف')
  const built = p('Thinking from the built environment', 'التفكير من البيئة المبنية')
  const water = p('Water, cotton and the Delta', 'المياه والقطن والدلتا')
  const walk = p(
    'A walk through Al-Ghuria: what the buildings remember',
    'جولة في الغورية: ما الذي تتذكره المباني',
  )
  const reading = item('5', water, [block('m5', '2026-10-27')])
  return [
    entry(
      '2',
      item('2', first, [block('m2', '2026-10-06')]),
      item('2', first, [block('m2', '2026-10-08', '19:00', '21:00')]),
    ),
    entry(
      '3',
      item('3', matter, [block('m3', '2026-10-13')]),
      item('3', matter, [block('m3', '2026-10-13')], true),
    ),
    entry('4', item('4', built, [block('m4', '2026-10-20')]), null),
    entry('5', reading, reading, {
      texts: [
        change(
          'materials',
          'en',
          ['Mitchell, Rule of Experts, ch. 1'],
          ['Mitchell, Rule of Experts, chs. 1 and 2', 'Barnes, Cultivating the Nile, introduction'],
        ),
      ],
    }),
    entry('6', item('6', archive, [block('m6', '2026-11-03')]), item('6', archive, [], false), {
      texts: [
        change('title', 'ar', ['التفكير من الأرشيف'], ['التفكير من الأرشيف: الوثيقة والغياب']),
        change(
          'description',
          'en',
          ['We read two files from the national archive.'],
          [
            'We read two files from the national archive and ask what they leave out. Bring one document from your own family.',
          ],
        ),
      ],
    }),
    entry('new:1', null, item('new:1', walk, [block('m9', '2026-12-12', '11:00', '14:00')])),
  ]
}

const translationLab = () => {
  const subjects = [
    'لماذا نترجم؟ وهل الترجمة ممارسة لغوية فحسب أم عملية فكرية مليئة بالانحيازات والاختيارات',
    'المعنى والسياق: كيف تتغير الكلمة حين تنتقل بين لغتين وبين زمنين',
    'الكتابة باللغة العربية الفصحى والعامية وما بينهما من مساحات للتفاوض',
    'الترجمة النسوية: من يتكلم، ومن يُترجَم عنه، ومن يملك حق الصياغة',
    'ترجمة أدب الأطفال: الإيقاع والصورة والقارئ الذي لا يقرأ وحده',
    'ترجمة العلوم الإنسانية: المصطلح بين النقل والتعريب والاشتقاق',
  ]
  return Array.from({ length: 30 }, (_, index) => {
    const id = String(index + 1)
    const title = `${subjects[index % subjects.length]} (${(index + 1).toLocaleString('ar-EG')})`
    const day = addDays('2026-04-05', index * 7)
    const before = item(id, title, [block(`m${id}`, day)])
    return entry(
      id,
      before,
      item(id, title, [block(`m${id}`, addDays(day, 1), '17:00', '19:30')]),
      index === 1 ? { conflict: 'changed' } : index === 3 ? { conflict: 'deleted' } : {},
    )
  })
}

export const sessionRequestsInbox = (locale: Locale, now: Date) => {
  const p = (en: string, ar: string) => (locale === 'ar' ? ar : en)
  const ago = (hours: number) => new Date(now.getTime() - hours * HOUR).toISOString()
  const course = (title: string) => ({ title, dashboard: SAMPLE_DASHBOARD_PATH })
  const row = (
    id: number,
    hours: number,
    unread: boolean,
    request: Omit<SessionRequest, 'state'>,
  ) =>
    ({
      nature: 'sessions',
      key: `sessions:${id}`,
      at: ago(hours),
      unread,
      request: { state: 'waiting', ...request },
    }) satisfies SessionsRow
  return {
    viewer: { id: 'admin:sample', name: p('Laila', 'ليلى'), side: 'admin' },
    now: now.toISOString(),
    rows: [
      row(1, 2, true, {
        course: course(p('Materialities of Empire', 'ماديات الإمبراطورية')),
        fellows: ['Lies T. Defever', 'Mostafa Taha'],
        reopensAt: '2026-12-12',
        entries: materialities(p),
        earlier: [
          {
            at: ago(24 * 9),
            state: 'declined',
            entries: 2,
            by: p('Nadia', 'نادية'),
            note: p(
              'The room is taken on that evening. Please choose another one.',
              'القاعة محجوزة في ذلك المساء. من فضلك اختر موعدًا آخر.',
            ),
          },
          { at: ago(24 * 16), state: 'withdrawn', entries: 1 },
        ],
      }),
      row(2, 30, false, {
        course: course(
          'مختبر الترجمة: ممارسة وتأمل في نقل المعنى بين العربية والإنجليزية للمبتدئين والمحترفين',
        ),
        fellows: ['سارة السباعي', 'Mostafa Taha'],
        entries: translationLab(),
        earlier: [],
      }),
    ],
    threads: {},
    failed: [],
  } satisfies InboxData
}
