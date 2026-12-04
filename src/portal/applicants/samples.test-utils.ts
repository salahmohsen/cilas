import type { Applicant, ApplicantsData } from '@/forms/applicants'
import type { ChoiceDecision } from '@/forms/application-status'
import type { Locale } from '@/i18n/routing'

import type { Choice } from './model'

export type SampleViewer = 'admin' | 'fellow'
export type SampleDensity = 'standard' | 'stress'

export const SPRING_2026 = 2026
export const FALL_2025 = 2025

export const COURSE = { unseen: 1, masr: 2, ecologies: 3, poetics: 4 } as const

export const FELLOW_COURSES: readonly number[] = [COURSE.unseen, COURSE.masr]

const FORM = 1
const FULL = 2000

type Words = Record<Locale, string>
const words = (en: string, ar: string) => ({ en, ar }) satisfies Words

const CYCLES = {
  [SPRING_2026]: words('Spring 2026', 'ربيع ٢٠٢٦'),
  [FALL_2025]: words('Fall 2025', 'خريف ٢٠٢٥'),
}

const COURSES: Record<number, { title: Words; question: Words; cycle: keyof typeof CYCLES }> = {
  [COURSE.unseen]: {
    title: words('Seeing the Unseen', 'رؤية اللامرئي'),
    question: words(
      'What do you want to learn to see in this course?',
      'ما الذي تريد أن تتعلّم رؤيته في هذا المقرر؟',
    ),
    cycle: SPRING_2026,
  },
  [COURSE.masr]: {
    title: words('Egypt vs Masr', 'مصر ومصر'),
    question: words(
      'Which Masr do you know best, and which one is far from you?',
      'أي «مصر» تعرفها أكثر، وأيها بعيدة عنك؟',
    ),
    cycle: SPRING_2026,
  },
  [COURSE.ecologies]: {
    title: words('Urban Ecologies', 'بيئات حضرية'),
    question: words(
      'Describe a place in your city that you would like to study.',
      'صف مكانًا في مدينتك تودّ أن تدرسه.',
    ),
    cycle: SPRING_2026,
  },
  [COURSE.poetics]: {
    title: words('Poetics of Space', 'شعريات المكان'),
    question: words(
      'Which room do you remember best, and why?',
      'ما الغرفة التي تتذكّرها أكثر من غيرها، ولماذا؟',
    ),
    cycle: FALL_2025,
  },
}

const BACKGROUNDS = [
  { value: 'student', label: words('Student', 'طالب أو طالبة') },
  { value: 'practitioner', label: words('Working in the arts', 'أعمل في الفنون') },
  { value: 'researcher', label: words('Researcher', 'باحث أو باحثة') },
  { value: 'other', label: words('Something else', 'غير ذلك') },
]

const ATTENDANCE = [
  { value: 'in-person', label: words('In person', 'حضوريًا') },
  { value: 'online', label: words('Online', 'عبر الإنترنت') },
]

const MOTIVATIONS: Words[] = [
  words(
    'I studied architecture and left it because I could not find a place for the questions I cared about. I want to learn with people who read slowly and argue kindly, and to bring my notebooks from Port Said into a shared room.',
    'درستُ العمارة وتركتها لأني لم أجد مكانًا للأسئلة التي تشغلني. أريد أن أتعلّم مع أناس يقرأون على مهل ويختلفون بلطف، وأن أحمل دفاتري من بورسعيد إلى غرفة نتشاركها جميعًا.',
  ),
  words(
    'For three years I have recorded the sounds of my street in Imbaba. I have hours of tape and no language for what is on it. I hope this cycle gives me that language, and people to test it with.',
    'منذ ثلاث سنوات أسجّل أصوات شارعي في إمبابة. عندي ساعات من التسجيلات ولا أملك لغة أصف بها ما فيها. أتمنّى أن تمنحني هذه الدورة تلك اللغة، وأناسًا أجرّبها معهم.',
  ),
  words(
    'I teach Arabic in a public school. My students ask why the books never mention the village they come from. I want better answers than the ones I give now.',
    'أدرّس اللغة العربية في مدرسة حكومية. يسألني تلاميذي لماذا لا تذكر الكتب القرية التي جاؤوا منها. أريد إجابات أفضل من التي أقدّمها الآن.',
  ),
]

const ANSWERS: Words[] = [
  words(
    'The things that are in front of me every day and that I have stopped noticing: who sweeps the stairs, which windows stay closed.',
    'الأشياء التي أمامي كل يوم وكففتُ عن ملاحظتها: من ينظّف السلّم، وأي النوافذ تظلّ مغلقة.',
  ),
  words(
    'The Masr of my grandmother, told in the kitchen. The one in official speeches is far from me.',
    'مصر جدتي كما تُروى في المطبخ. أما التي في الخطب الرسمية فبعيدة عني.',
  ),
  words(
    'The canal behind our building. It was filled in last year and people still walk around it.',
    'الترعة خلف عمارتنا. رُدمت العام الماضي وما زال الناس يلتفّون حولها.',
  ),
]

const CONTRIBUTION = (locale: Locale) => ({
  options: [{ amount: 600 }, { amount: 800 }, { amount: FULL, default: true }],
  need_based_deductions: true,
  note: words(
    'No one is turned away because of the contribution.',
    'لا يُرفض أحد بسبب قيمة المساهمة.',
  )[locale],
})

const formFields = (locale: Locale) =>
  [
    { blockType: 'text', name: 'name', label: words('Name', 'الاسم')[locale], required: true },
    {
      blockType: 'email',
      name: 'email',
      label: words('Email', 'البريد الإلكتروني')[locale],
      required: true,
    },
    {
      blockType: 'select',
      name: 'background',
      label: words('What do you do now?', 'ماذا تفعل الآن؟')[locale],
      options: BACKGROUNDS.map(({ value, label }) => ({ value, label: label[locale] })),
      required: true,
    },
    {
      blockType: 'radio',
      name: 'attendance',
      label: words('How will you attend?', 'كيف ستحضر؟')[locale],
      options: ATTENDANCE.map(({ value, label }) => ({ value, label: label[locale] })),
      required: true,
    },
    {
      blockType: 'textarea',
      name: 'motivation',
      label: words('Why CILAS, and why now?', 'لماذا CILAS، ولماذا الآن؟')[locale],
      required: true,
    },
  ] satisfies Applicant['fields']

type Chosen = {
  course: number
  decision?: ChoiceDecision
  reduced?: number
  emailFailed?: boolean
}

type Person = {
  id: number
  name: string
  email: string
  daysAgo: number
  choices: Chosen[]
}

const { unseen, masr, ecologies, poetics } = COURSE

const SPRING: Person[] = [
  {
    id: 101,
    name: 'سلمى إبراهيم عبد الحميد الشاذلي',
    email: 'salma.shazly@example.com',
    daysAgo: 1,
    choices: [
      { course: unseen, decision: 'accepted' },
      { course: masr },
      { course: ecologies, decision: 'rejected' },
    ],
  },
  {
    id: 102,
    name: 'عبد الرحمن محمد صلاح الدين المنصوري',
    email: 'abdelrahman.mansoury@example.com',
    daysAgo: 2,
    choices: [
      { course: unseen, reduced: 800 },
      { course: masr, reduced: 800 },
    ],
  },
  {
    id: 103,
    name: 'Nour Hassan',
    email: 'nour.hassan@example.com',
    daysAgo: 2,
    choices: [{ course: masr }, { course: unseen, decision: 'accepted' }],
  },
  {
    id: 104,
    name: 'Youssef Adel',
    email: 'youssef.adel@example.com',
    daysAgo: 3,
    choices: [{ course: ecologies }, { course: unseen }],
  },
  {
    id: 105,
    name: 'Mariam Fawzy',
    email: 'mariam.fawzy@example.com',
    daysAgo: 3,
    choices: [{ course: unseen, reduced: 800 }],
  },
  {
    id: 106,
    name: 'Karim El-Sayed',
    email: 'karim.elsayed@example.com',
    daysAgo: 4,
    choices: [{ course: masr }],
  },
  {
    id: 107,
    name: 'هدى محمود',
    email: 'hoda.mahmoud@example.com',
    daysAgo: 4,
    choices: [{ course: ecologies, reduced: 600 }],
  },
  {
    id: 108,
    name: 'Omar Shafik',
    email: 'omar.shafik@example.com',
    daysAgo: 5,
    choices: [{ course: masr, decision: 'accepted', emailFailed: true }],
  },
  {
    id: 109,
    name: 'Farida Nabil',
    email: 'farida.nabil@example.com',
    daysAgo: 6,
    choices: [{ course: ecologies, decision: 'accepted' }],
  },
  {
    id: 110,
    name: 'Dina Mostafa',
    email: 'dina.mostafa@example.com',
    daysAgo: 6,
    choices: [{ course: unseen }],
  },
  {
    id: 111,
    name: 'أحمد طارق',
    email: 'ahmed.tarek@example.com',
    daysAgo: 8,
    choices: [{ course: masr, decision: 'rejected', reduced: 600 }],
  },
  {
    id: 112,
    name: 'Laila Kamal',
    email: 'laila.kamal@example.com',
    daysAgo: 9,
    choices: [{ course: ecologies }],
  },
  {
    id: 113,
    name: 'Hany Wagdy',
    email: 'hany.wagdy@example.com',
    daysAgo: 11,
    choices: [{ course: unseen }],
  },
  {
    id: 114,
    name: 'Sherine Amin',
    email: 'sherine.amin@example.com',
    daysAgo: 12,
    choices: [
      { course: unseen, decision: 'accepted', emailFailed: true },
      { course: masr, decision: 'rejected' },
    ],
  },
]

const ARCHIVE: Person[] = [
  {
    id: 201,
    name: 'Rana Sobhy',
    email: 'rana.sobhy@example.com',
    daysAgo: 190,
    choices: [{ course: poetics, decision: 'accepted' }],
  },
  {
    id: 202,
    name: 'مصطفى عبد العزيز',
    email: 'mostafa.abdelaziz@example.com',
    daysAgo: 192,
    choices: [{ course: poetics, decision: 'rejected' }],
  },
  {
    id: 203,
    name: 'Mina Girgis',
    email: 'mina.girgis@example.com',
    daysAgo: 195,
    choices: [{ course: poetics, decision: 'accepted', reduced: 800 }],
  },
]

const STRESS_NAMES = [
  'عبد الرحمن محمد عبد الفتاح أبو المكارم السكندري',
  'Alexandra Konstantinopoulou-Abdelmessih',
  'فاطمة الزهراء حسين عبد المنعم البنداري',
  'Mohamed Abdelrahman Elshahawy',
  'نورهان',
  'Jo Li',
  'إسراء عبد الوهاب محمود الدسوقي الشرقاوي',
  'Christopher-Emmanuel Wissa Tadros',
]
const STRESS_DECISIONS: ChoiceDecision[] = ['pending', 'pending', 'pending', 'accepted', 'rejected']
const STRESS_COURSES = [unseen, masr, ecologies]

const stressPeople = () =>
  Array.from({ length: 40 }, (_, index) => ({
    id: 1000 + index,
    name: STRESS_NAMES[index % STRESS_NAMES.length]!,
    email: `applicant.with.a.rather.long.address.${index}@example.com`,
    daysAgo: 1 + (index % 20),
    choices: [
      {
        course: STRESS_COURSES[index % STRESS_COURSES.length]!,
        decision: STRESS_DECISIONS[index % STRESS_DECISIONS.length],
        ...(index % 4 === 0 ? { reduced: 800 } : {}),
      },
    ],
  })) satisfies Person[]

const DAY = 86_400_000

function applicationOf(person: Person, locale: Locale, now: number) {
  const submitted = new Date(now - person.daysAgo * DAY).toISOString()
  const fields = formFields(locale)
  const values: Record<string, string> = {
    name: person.name,
    email: person.email,
    background: BACKGROUNDS[person.id % BACKGROUNDS.length]!.value,
    attendance: ATTENDANCE[person.id % ATTENDANCE.length]!.value,
    motivation: MOTIVATIONS[person.id % MOTIVATIONS.length]![locale],
  }
  const choices = person.choices.map((pick, index) => {
    const course = COURSES[pick.course]!
    const label = course.question[locale]
    const decision = pick.decision ?? 'pending'
    return {
      course: pick.course,
      title: course.title[locale],
      decision,
      decided: decision === 'pending' ? null : submitted,
      emailFailed: pick.emailFailed === true,
      cover: undefined,
      cycle: { id: course.cycle, title: CYCLES[course.cycle][locale] },
      fields: [{ blockType: 'textarea', name: 'why', label, required: true }],
      answers: [
        { name: 'why', label, value: ANSWERS[(person.id + index) % ANSWERS.length]![locale] },
      ],
      contribution: CONTRIBUTION(locale),
      amount: pick.reduced ?? FULL,
      need_reduction: pick.reduced !== undefined,
    } satisfies Choice
  })
  const waiting = choices.some((choice) => choice.decision === 'pending')
  return {
    id: person.id,
    name: person.name,
    email: person.email,
    submitted,
    status: waiting
      ? 'new'
      : choices.some((choice) => choice.decision === 'accepted')
        ? 'accepted'
        : 'rejected',
    decided: waiting ? null : submitted,
    target: 'courses',
    programme: null,
    formId: FORM,
    fields,
    answers: fields.flatMap((field) =>
      'name' in field
        ? [
            {
              name: field.name,
              label: ('label' in field && field.label) || field.name,
              value: values[field.name] ?? '',
            },
          ]
        : [],
    ),
    choices,
  } satisfies Applicant
}

const taughtBy = (applications: Applicant[], courses: readonly number[]) =>
  applications.flatMap((application) => {
    const choices = application.choices.filter((choice) => courses.includes(choice.course))
    return choices.length ? [{ ...application, choices }] : []
  })

export const PROGRAMME = { bridge: 1 } as const

const PROGRAMME_TITLE = words('Bridge Programme', 'برنامج الجسر')

const PROGRAMME_PEOPLE = [
  { id: 301, name: 'Tamer Bahgat', daysAgo: 1, decision: 'pending', emailFailed: false },
  { id: 302, name: 'Salwa Ramzy', daysAgo: 2, decision: 'rejected', emailFailed: false },
  { id: 303, name: 'Adham Lotfy', daysAgo: 3, decision: 'accepted', emailFailed: false },
  { id: 304, name: 'Nadine Sami', daysAgo: 4, decision: 'accepted', emailFailed: true },
] as const

const programmeApplicationOf = (
  person: (typeof PROGRAMME_PEOPLE)[number],
  locale: Locale,
  now: number,
) => {
  const email = `${person.name.split(' ')[0]!.toLowerCase()}@example.com`
  const base = applicationOf({ ...person, email, choices: [] }, locale, now)
  const decided = person.decision === 'pending' ? null : base.submitted
  return {
    ...base,
    status: person.decision === 'pending' ? 'new' : person.decision,
    decided,
    target: 'programmes',
    programme: {
      id: PROGRAMME.bridge,
      title: PROGRAMME_TITLE[locale],
      cover: undefined,
      decision: person.decision,
      decided,
      emailFailed: person.emailFailed,
    },
  } satisfies Applicant
}

export function sampleApplicants({
  locale,
  viewer = 'admin',
  density = 'standard',
  programmes = false,
  now,
}: {
  locale: Locale
  viewer?: SampleViewer
  density?: SampleDensity
  programmes?: boolean
  now: string
}) {
  const at = Date.parse(now)
  const people = [...(density === 'stress' ? stressPeople() : SPRING), ...ARCHIVE]
  const all = people.map((person) => applicationOf(person, locale, at))
  const own = viewer === 'fellow' ? taughtBy(all, FELLOW_COURSES) : all
  const applications: Applicant[] =
    programmes && viewer === 'admin'
      ? [...own, ...PROGRAMME_PEOPLE.map((person) => programmeApplicationOf(person, locale, at))]
      : own
  const courses = Object.keys(COURSES)
    .map(Number)
    .filter((id) => viewer === 'admin' || FELLOW_COURSES.includes(id))
    .map((id) => ({
      id,
      title: COURSES[id]!.title[locale],
      count: applications.filter((a) => a.choices.some((c) => c.course === id)).length,
    }))
  return {
    data: { courses, applications } satisfies ApplicantsData,
    activeCycle: SPRING_2026,
  }
}
