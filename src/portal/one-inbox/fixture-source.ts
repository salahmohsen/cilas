/**
 * Typed sample data for the preview. Titles, authors, session titles, reading
 * orders and quoted text come from public CILAS content. The messages, the
 * changes, the dates and the admin names are invented. The tests read it; the
 * route reads `payload-source.ts`.
 */
import type { Locale } from '@/i18n/routing'
import { localizedLink } from '@/lib/document-href'
import type { PersonProfile } from '@/lib/space-members'
import type { ReviewedCollection } from '@/lib/reviewed-fields'
import { reviewKey } from '@/lib/reviewed-collections'
import { PORTAL_PATH } from '@/lib/portal-path'
import type { ChangePart, ContentLang } from '@/lib/thread-parts'
import { isOpenStatus, threadStatusOf, type ThreadStatus } from '@/lib/thread-state'
import { wordMarks } from '@/lib/word-marks'

import { threadRow } from './thread-model'
import type {
  Actor,
  ApplicantsRow,
  ChangeEvent,
  DecisionOptions,
  InboxData,
  InboxRow,
  InboxSource,
  ItemOwner,
  ItemThread,
  ItemType,
  PublishTier,
  ReviewerRole,
  Side,
  StatusEvent,
  ThreadEvent,
  UpdateRow,
  Viewer,
} from './types'

export type FixtureScenario = 'normal' | 'empty' | 'error'

const HOUR = 3_600_000

const COLLECTIONS: Record<ItemType, ReviewedCollection> = {
  article: 'articles',
  course: 'courses',
  publication: 'publications',
}

const person = (name: string, side: Side = 'owner'): Actor => ({
  id: `${side}:${name}`,
  name,
  side,
})

/** An owner with the role and card the Payload source reads. */
const ownedBy = (
  id: number,
  name: string,
  role: ReviewerRole,
  card: Partial<PersonProfile> = {},
): ItemOwner => ({
  name,
  role,
  person: { id, name, photo: null, bio: null, links: [], href: null, ...card },
})

/** An event before it has its id and its time. */
type Draft = (
  | Omit<Extract<ThreadEvent, { kind: 'message' }>, 'id' | 'at'>
  | Omit<StatusEvent, 'id' | 'at'>
  | Omit<ChangeEvent, 'id' | 'at'>
) & { hoursAgo: number }

const message = (actor: Actor, hoursAgo: number, body: string): Draft => ({
  kind: 'message',
  actor,
  hoursAgo,
  body,
})
const send = (actor: Actor, hoursAgo: number, version: number, parts: ChangePart[]): Draft => ({
  kind: 'change',
  source: 'owner-send',
  actor,
  hoursAgo,
  version,
  parts,
})

const text = (
  paragraph: number,
  lang: ContentLang,
  before: string,
  after: string,
  of?: number,
): ChangePart => ({
  op: 'text',
  field: 'body',
  paragraph,
  ...(of === undefined ? {} : { of }),
  lang,
  segments: wordMarks(before, after, lang),
})

type ThreadSeed = {
  id: number
  type: ItemType
  title: string
  owners: ItemOwner[]
  /** The tier the site showed before the thread; null when it was not live. */
  liveTier?: PublishTier | null
  /** Live with no tier: a publication has none. */
  live?: boolean
  requestedTier?: PublishTier
  space?: { name: string } | null
  events: Draft[]
  /** For each side, how many events they have read. All of them when left out. */
  read?: Partial<Record<Side, number>>
  ownerDraft?: ChangePart[]
}

export const createFixtureSource = ({
  locale,
  side = 'admin',
  scenario = 'normal',
  now,
}: {
  locale: Locale
  side?: Side
  scenario?: FixtureScenario
  now: Date
}): InboxSource => ({
  load: async () => fixtureInbox({ locale, side, scenario, now }),
})

const fixtureInbox = ({
  locale,
  side,
  scenario,
  now,
}: {
  locale: Locale
  side: Side
  scenario: FixtureScenario
  now: Date
}): InboxData => {
  const p = (en: string, ar: string) => (locale === 'ar' ? ar : en)
  const ago = (hours: number) => new Date(now.getTime() - hours * HOUR).toISOString()
  const raju = person(p('Raju Hittalamani', 'راجو هيتالاماني'))
  const admin = person(p('Laila', 'ليلى'), 'admin')
  const secondAdmin = person(p('Nadia', 'نادية'), 'admin')
  const viewer: Viewer = side === 'admin' ? admin : raju

  const cycles = [
    { id: '1', title: p('Spring cycle (sample)', 'دورة الربيع (عينة)') },
    { id: '2', title: p('Autumn cycle (sample)', 'دورة الخريف (عينة)') },
  ]

  // The sample admin decides every item; the sample owner sends their own.
  // An open item waits with the admins, as its submitted copy.
  const decisionFor = (seed: ThreadSeed, status: ThreadStatus): DecisionOptions => {
    const owns = seed.owners.some(({ name }) => name === viewer.name)
    const copy = isOpenStatus(status)
      ? {
          updatedAt: ago(1),
          request: status === 'removal' ? ('removal' as const) : ('changes' as const),
        }
      : null
    return {
      canDecide: side === 'admin',
      canSend: owns,
      canWithdraw: owns && seed.type !== 'publication' && copy !== null,
      copy,
      defaultCycle: null,
      tiers: seed.type === 'publication' ? [] : ['community', 'public'],
      defaultTier:
        seed.type === 'publication'
          ? null
          : (seed.requestedTier ??
            seed.liveTier ??
            (seed.type === 'course' ? 'public' : 'community')),
      cycles: seed.type === 'course' ? cycles : null,
      canAssignReviewers: side === 'admin' && isOpenStatus(status),
      canInitialApprove: false,
      initialApproval: null,
      canWriteInternalNote: side === 'admin',
    }
  }

  const threadOf = (seed: ThreadSeed): ItemThread => {
    const collection = COLLECTIONS[seed.type]
    const key = reviewKey(collection, seed.id)
    const events = seed.events.map(({ hoursAgo, ...draft }, index): ThreadEvent => ({
      ...draft,
      id: `${key}:${index}`,
      at: ago(hoursAgo),
    }))
    const readCount = seed.read?.[side] ?? events.length
    const liveAtStart = Boolean(seed.liveTier ?? seed.live)
    const liveTierAtStart = seed.liveTier ?? null
    const decision = decisionFor(seed, threadStatusOf({ events, liveAtStart, liveTierAtStart }))
    return {
      key,
      documentId: seed.id,
      type: seed.type,
      collection,
      title: seed.title,
      owners: seed.owners,
      liveAtStart,
      liveTierAtStart,
      requestedTier: seed.requestedTier ?? null,
      ...(seed.space === undefined ? {} : { space: seed.space }),
      links: {
        dashboard: `/admin/collections/${collection}/${seed.id}`,
        preview:
          seed.type === 'publication'
            ? null
            : `/api/preview?collection=${collection}&slug=sample-${seed.id}&locale=en`,
        live: null,
      },
      reviewers: [],
      events,
      lastReadEventId: events[readCount - 1]?.id ?? null,
      decision,
      ownerDraft:
        decision.canSend && seed.type !== 'publication' && decision.copy?.request !== 'removal'
          ? (seed.ownerDraft ?? [])
          : null,
    }
  }

  const rajuOwner = ownedBy(1, raju.name, 'member', {
    bio: p('Writes about walking in the old city.', 'يكتب عن المشي في المدينة القديمة.'),
    links: [{ kind: 'website', url: 'https://example.org/raju' }],
  })

  const walking = threadOf({
    id: 150,
    type: 'article',
    title: 'Walking through History',
    owners: [rajuOwner],
    requestedTier: 'community',
    events: [
      send(raju, 216, 1, [
        {
          op: 'submission',
          lang: 'en',
          requestedTier: 'community',
          words: 1240,
          excerpt:
            'CILAS is located in the heart of Islamic Cairo in Al-Ghuria, a few minutes away from the world renowned Al-Azhar mosque.',
        },
      ]),
      message(
        admin,
        150,
        'Thank you, Raju. Please add the date and the place of the walk. The rest reads well.',
      ),
      message(
        raju,
        140,
        'Thank you. I will add them. May I keep the cover? It is the only photo from that walk.',
      ),
      message(secondAdmin, 130, 'Yes, keep the cover. Please add a credit line for the photo.'),
      send(raju, 98, 2, [
        { op: 'title', lang: 'en', from: 'Walking in History', to: 'Walking through History' },
        text(
          1,
          'en',
          'CILAS is located in the heart of Islamic Cairo in Al-Ghuria, a few minutes away from the world renowned Al-Azhar mosque.',
          'CILAS is located in the heart of Islamic Cairo in Al-Ghuria, a few minutes away from the world renowned Al-Azhar mosque. We walked there in March 2016, with the core course group.',
          9,
        ),
      ]),
      message(
        admin,
        60,
        'Thanks. Who is “the core course group”? Readers outside CILAS do not know it.',
      ),
      message(raju, 22, 'Good point. I named the Core Course and added the photo credit.'),
      send(raju, 20, 3, [
        text(
          1,
          'en',
          'We walked there in March 2016, with the core course group.',
          'We walked there in March 2016, with the participants of the Core Course.',
          9,
        ),
        {
          op: 'details',
          rows: [
            { field: 'coverCredit', to: p('Photo: Raju Hittalamani', 'تصوير: راجو هيتالاماني') },
          ],
        },
      ]),
      {
        kind: 'change',
        source: 'dashboard-edit',
        actor: secondAdmin,
        hoursAgo: 3,
        parts: [
          text(
            1,
            'en',
            'CILAS is located in the heart of Islamic Cairo in Al-Ghuria, a few minutes away from the world renowned Al-Azhar mosque.',
            'CILAS is located in the heart of Islamic Cairo in al-Ghuriyya, a few minutes away from the world renowned Al-Azhar mosque.',
            9,
          ),
        ],
      },
    ],
    read: { admin: 6, owner: 8 },
    ownerDraft: [
      text(
        2,
        'en',
        'The walk began at the mosque.',
        'The walk began at the door of the mosque.',
        9,
      ),
    ],
  })

  const materialities = threadOf({
    id: 217,
    type: 'course',
    title: 'Materialities of Empire',
    owners: [
      ownedBy(2, 'Lies T. Defever', 'fellow', { photo: '/assets/images/pigeons-tower.jpg' }),
    ],
    liveTier: 'public',
    space: { name: 'Materialities of Empire' },
    events: [
      send(person('Lies T. Defever'), 50, 2, [
        {
          op: 'details',
          rows: [{ field: 'subtitle', to: 'A reading course on matter and empire' }],
        },
        {
          op: 'sessions',
          items: [
            { change: 'kept', title: 'Empire I: what is empire to us?' },
            {
              change: 'renamed',
              title: 'Materialities II: STS and the material tout-monde',
              was: 'materialities II: STS and the material tout-monde',
            },
            { change: 'added', title: 'Thinking from the archive' },
            { change: 'removed', title: 'thinking from the built environment' },
          ],
        },
        {
          op: 'people',
          role: 'fellows',
          added: ['Mostafa Taha'],
          removed: [],
          kept: ['Lies T. Defever'],
        },
      ]),
      message(admin, 30, 'Is Mostafa Taha leading “Thinking from the archive”?'),
      message(
        person('Lies T. Defever'),
        26,
        'Yes. He leads session 3 and joins the reading group after it.',
      ),
    ],
    read: { admin: 2 },
  })

  const translationLab = threadOf({
    id: 225,
    type: 'course',
    title: 'مختبر الترجمة',
    owners: [ownedBy(3, 'سارة السباعي', 'fellow'), ownedBy(4, 'Mostafa Taha', 'fellow')],
    space: null,
    events: [
      send(person('سارة السباعي'), 60, 1, [
        {
          op: 'submission',
          lang: 'ar',
          excerpt:
            'لماذا نترجم؟ وهل الترجمة هي مجرد ممارسة لغوية، أم عملية فكرية مليئة بالانحيازات والاختيارات عند كل منعطف؟',
        },
        {
          op: 'sessions',
          lang: 'ar',
          allNew: true,
          items: [
            'لماذا نترجم؟',
            'المعنى والسياق',
            'الكتابة باللغة العربية',
            'الترجمة النسوية',
            'الأنواع المختلفة للمحتوى',
            'ترجمة أدب الأطفال',
            'ترجمة العلوم الإنسانية',
          ].map((title) => ({ change: 'added' as const, title })),
        },
        {
          op: 'people',
          role: 'fellows',
          added: ['سارة السباعي', 'Mostafa Taha'],
          removed: [],
          kept: [],
        },
      ]),
    ],
    read: { admin: 0 },
  })

  const karim = person(p('Karim-Yassin Goessinger', 'كريم ياسين جوسنجر'))
  const pigeonTowers = threadOf({
    id: 3669,
    type: 'publication',
    title: p('On the Emergence of Pigeon Towers', 'حول نشوء أبراج الحمام'),
    owners: [ownedBy(5, karim.name, 'admin')],
    live: true,
    events: [
      send(karim, 30, 2, [
        {
          op: 'order',
          items: [
            { title: 'On the Emergence of Pigeon Towers - Foreword', from: 1, to: 1 },
            { title: 'On Ignorance', from: 5, to: 2 },
            {
              title: 'Diversity and Differentiation in the Dialectic of Liberal Arts',
              from: 2,
              to: 3,
            },
            {
              title: 'Playing Our Selves: An Aesthetic Education for the Twenty-First Century',
              from: 3,
              to: 4,
            },
            { title: 'Equality and Intimacy: An Imaginary Construction', from: 4, to: 5 },
          ],
        },
        { op: 'details', rows: [{ field: 'licence', from: 'CC BY-NC-SA', to: 'CC BY-SA' }] },
      ]),
      message(admin, 20, 'Why does “On Ignorance” move up to place 2?'),
      message(karim, 8, 'It is the essay the other essays answer. Readers need it early.'),
    ],
    read: { admin: 2 },
  })

  const hussein = person(p('Hussein El-Hag', 'حسين الحاج'))
  const translationAsEducation = threadOf({
    id: 3670,
    type: 'publication',
    title: p('Translation as Education', 'الترجمة بصفتها تعليمًا'),
    owners: [ownedBy(6, hussein.name, 'member')],
    live: true,
    events: [
      send(hussein, 50, 2, [
        {
          op: 'cover',
          from: {
            src: '/assets/images/cilas-classroom.jpg',
            alt: p('A CILAS classroom', 'قاعة درس في سيلاس'),
          },
          to: {
            src: '/assets/images/pigeons-tower.jpg',
            alt: p('A pigeon tower', 'برج حمام'),
          },
        },
      ]),
      message(admin, 30, 'The new cover has no credit line. Who made the photo?'),
      message(
        hussein,
        2,
        'A student of the core course made it. I will add the credit in the next version.',
      ),
    ],
    read: { admin: 2 },
  })

  const whoseCar = threadOf({
    id: 149,
    type: 'article',
    title: "Dude Where's My Car?",
    owners: [rajuOwner],
    liveTier: 'public',
    events: [
      {
        kind: 'change',
        source: 'removal-request',
        actor: raju,
        hoursAgo: 20,
        parts: [{ op: 'removal', reason: 'I want to publish a new version later.' }],
      },
    ],
    read: { admin: 0 },
  })

  const nasser = person(p('Mohamed Nasser', 'محمد ناصر'))
  const horses = threadOf({
    id: 147,
    type: 'article',
    title: 'من يملكُ الخيل؟',
    owners: [ownedBy(7, nasser.name, 'member')],
    liveTier: 'public',
    requestedTier: 'public',
    events: [
      send(nasser, 44, 2, [
        text(
          2,
          'ar',
          'في نهارٍ خريفيٍّ بأرض الفروسية في بلبيس، يُقام مهرجانُ الشرقية للخيول العربية؛ المهرجانُ الوحيد في مصر الذي تحتفي فيه محافظةٌ بالحصان بوصفه جزءًا من هويتها.',
          'في نهارٍ خريفيٍّ بأرض الفروسية في بلبيس، يُقام مهرجانُ الشرقية للخيول العربية؛ المهرجانُ الأكبر في مصر الذي تحتفي فيه محافظةٌ بالحصان بوصفه جزءًا من هويتها.',
        ),
        {
          op: 'text',
          field: 'body',
          paragraph: 4,
          lang: 'ar',
          added: true,
          segments: [
            {
              op: 'add',
              text: 'الخيل في مصر ليست مجرّد حيواناتٍ جميلةٍ تُعرَض في مهرجانات؛ إنّها مفتاحٌ لفهم العلاقة المعقّدة بين التاريخ والقبيلة والدولة.',
            },
          ],
        },
      ]),
      message(admin, 30, 'هل كلمة «الأكبر» صحيحة؟ في النسخة المنشورة كتبتَ «الوحيد». هل عندك مصدر؟'),
      message(
        nasser,
        6,
        'نعم. يُقام الآن مهرجان ثانٍ للخيول، لذلك لم تعد «الوحيد» صحيحة. المصدر صفحة المهرجان.',
      ),
    ],
    read: { admin: 2 },
  })

  const nazih = person(p('Nazih Hallouda', 'نزيه هلوده'))
  const attentive = threadOf({
    id: 151,
    type: 'article',
    title: p('I became more attentive to words', 'بقيت منتبه للكلمات'),
    owners: [ownedBy(8, nazih.name, 'student')],
    liveTier: 'community',
    requestedTier: 'community',
    events: [
      send(nazih, 40, 2, [
        text(
          4,
          'en',
          'I wish to that my left hand could be as ninja as my right.',
          'I wish that my left hand could be as ninja as my right.',
        ),
        text(
          1,
          'ar',
          'أنا بقيت منتبه للكلمات أكتر من الاول، بحب ادون النكت و أحفظ السطور اللى فتنتنى.',
          'أنا بقيت منتبه للكلمات أكتر من الاول، بحب أدوّن النكت و أحفظ السطور اللى فتنتنى.',
        ),
      ]),
      message(admin, 12, 'Is “ninja” on purpose? The line «إحنا بنتكحرت هنا» stays as it is.'),
    ],
  })

  const impressions = threadOf({
    id: 154,
    type: 'article',
    title: 'First Impressions of CILAS',
    owners: [ownedBy(9, 'Mai Osman', 'student')],
    requestedTier: 'community',
    events: [
      send(person('Mai Osman'), 5, 1, [
        {
          op: 'submission',
          lang: 'en',
          requestedTier: 'community',
          words: 860,
          excerpt:
            '“When I first arrived at CILAS, I wasn’t sure what to expect. But on the first day of the orientation, I realized that I am in a place with like-minded people who share similar questions about life and are trying to understand themselves and the world.”',
        },
      ]),
    ],
    read: { admin: 0 },
  })

  const illustrations = threadOf({
    id: 160,
    type: 'article',
    title: p(
      'Illustrations and Reflections on the Core Courses',
      'رسومات وتأملات عن المساقات الأساسية',
    ),
    owners: [ownedBy(10, p('Salma Mostafa', 'سلمى مصطفى'), 'member')],
    requestedTier: 'community',
    events: [
      send(person('Salma Mostafa'), 30, 1, [
        { op: 'submission', lang: 'en', requestedTier: 'community', words: 640 },
      ]),
      message(admin, 20, 'The drawings are lovely. Can you add one line on each course?'),
      {
        kind: 'status',
        actor: person('Salma Mostafa'),
        hoursAgo: 7,
        status: 'withdrawn',
        note: 'I will send it again next term with the new drawings.',
      },
    ],
  })

  const voltaire = threadOf({
    id: 141,
    type: 'article',
    title: 'Voltaire and the pigeons',
    owners: [ownedBy(5, karim.name, 'admin')],
    requestedTier: 'community',
    events: [
      send(karim, 120, 1, [
        {
          op: 'submission',
          lang: 'en',
          requestedTier: 'community',
          excerpt:
            'Most recently I have imagined pigeon towers. It was about a month ago that I went up to the roof of CILAS to read Candide, an edition printed in the late 40s.',
        },
      ]),
      { kind: 'status', actor: admin, hoursAgo: 90, status: 'published', tier: 'community' },
    ],
  })

  const every = [
    walking,
    materialities,
    translationLab,
    pigeonTowers,
    translationAsEducation,
    whoseCar,
    horses,
    attentive,
    impressions,
    illustrations,
    voltaire,
  ]
  const mine = every.filter((thread) => thread.owners.some(({ name }) => name === viewer.name))
  const threads = scenario === 'empty' ? [] : side === 'admin' ? every : mine

  const applicants: ApplicantsRow = {
    nature: 'applicants',
    key: 'applicants',
    courses: [
      { title: 'the space lab', count: 12 },
      { title: 'Writing Capitalism', count: 6 },
    ],
    at: ago(26),
    unread: true,
    href: localizedLink(`${PORTAL_PATH}/applicants`, locale),
  }

  const update = (
    id: number,
    kind: UpdateRow['kind'],
    hours: number,
    body: string,
    href: string,
    unread: boolean,
    actor?: UpdateRow['actor'],
  ): UpdateRow => ({
    nature: 'update',
    key: `update:${id}`,
    kind,
    text: body,
    ...(actor ? { actor } : {}),
    at: ago(hours),
    unread,
    href,
  })

  const allUpdates: UpdateRow[] =
    side === 'admin'
      ? [
          update(
            1,
            'comment',
            1,
            p(
              'New comment in CILAS community on “Refusing Work and the tyranny of productivity”.',
              'تعليق جديد في مجتمع سيلاس على «رفض العمل وطغيان الإنتاجية».',
            ),
            `${PORTAL_PATH}/community`,
            true,
            { name: raju.name },
          ),
          update(
            2,
            'event_changed',
            50,
            p(
              '“Refusing Work and the tyranny of productivity” moved to Tuesday 18:00.',
              '«رفض العمل وطغيان الإنتاجية» انتقل إلى الثلاثاء 18:00.',
            ),
            `${PORTAL_PATH}/calendar`,
            false,
          ),
        ]
      : [
          update(
            3,
            'reply',
            3,
            p(
              'New reply to your comment in Fellows community.',
              'رد جديد على تعليقك في مجتمع الزملاء.',
            ),
            `${PORTAL_PATH}/community`,
            true,
          ),
        ]
  const updates =
    scenario === 'empty' ? allUpdates.map((row) => ({ ...row, unread: false })) : allUpdates

  const showApplicants = side === 'admin' && scenario === 'normal'
  const rows: InboxRow[] = [
    ...threads.map((thread) => threadRow(thread, viewer)),
    ...(showApplicants ? [applicants] : []),
    ...updates,
  ]

  return {
    viewer,
    now: now.toISOString(),
    rows,
    threads: Object.fromEntries(threads.map((thread) => [thread.key, thread])),
    failed: scenario === 'error' ? ['applicants'] : [],
  }
}
