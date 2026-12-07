import { type Locale, otherLocale } from '@/i18n/routing'
import { mediaCover, mediaPopulate } from '@/lib/media-image'
import { plainText } from '@/lib/plaintext'
import { relId } from '@/lib/relation'
import type { Payload } from 'payload'

import { getSpeakerEvents } from '@/api/events.api'
import { getFellowStudyRows, type StudyRow } from '@/api/study-index'
import { orderEvents } from '@/lib/events'
import type { Article, Event, Person, User } from '@/payload-types'

/**
 * A person as a visitor sees them. Name and bio fall back to the other
 * language when missing in the site language (CONTENT language rule). Joins
 * stay off: they hold enrollments and memberships, which are not public.
 */
export const getPerson = async (
  payload: Payload,
  slug: string,
  locale: Locale,
): Promise<Person | undefined> => {
  const { docs } = await payload.find({
    collection: 'people',
    where: { slug: { equals: slug } },
    limit: 1,
    depth: 1,
    joins: false,
    locale,
    fallbackLocale: otherLocale(locale),
    overrideAccess: false,
  })
  return docs[0]
}

export type Credit = { article: Article; role: string; label?: string | null }

export type Contributions = {
  /** Articles the person wrote (or whose original they wrote). */
  written: Article[]
  /** Articles the person translated, edited or otherwise worked on. */
  credited: Credit[]
  /** Published public courses the person taught, as the study list's rows, newest first. */
  taught: StudyRow[]
  /** Published public events the person speaks at, newest first. */
  events: Event[]
}

/**
 * What a person has contributed that a visitor may see: published articles
 * they wrote or are credited on, the public courses they taught and the
 * public events they speak at.
 */
export const getContributions = async (
  payload: Payload,
  person: Pick<Person, 'id' | 'slug'>,
  locale: Locale,
): Promise<Contributions> => {
  const personId = person.id
  const query = {
    locale,
    fallbackLocale: otherLocale(locale),
    overrideAccess: false,
    depth: 2,
    limit: 100,
  } as const
  const [byAuthor, byOriginal, byCredit, taught, speaking] = await Promise.all([
    payload.find({
      collection: 'articles',
      where: { and: [{ authors: { in: [personId] } }, { _status: { equals: 'published' } }] },
      sort: '-published_date',
      ...query,
    }),
    payload.find({
      collection: 'articles',
      where: {
        and: [
          { 'translation.original_authors': { in: [personId] } },
          { _status: { equals: 'published' } },
        ],
      },
      sort: '-published_date',
      ...query,
    }),
    payload.find({
      collection: 'articles',
      where: {
        and: [{ 'credits.people': { in: [personId] } }, { _status: { equals: 'published' } }],
      },
      sort: '-published_date',
      ...query,
    }),
    // The study list's own index, so a row reads as it does on /study.
    getFellowStudyRows(locale, person.slug ?? String(personId)),
    getSpeakerEvents(payload, locale, personId),
  ])

  const written = [...byAuthor.docs]
  for (const a of byOriginal.docs) if (!written.some((w) => w.id === a.id)) written.push(a)

  const credited: Credit[] = []
  for (const article of byCredit.docs) {
    for (const c of article.credits ?? []) {
      const named = c.people.some((p) => relId(p) === personId)
      if (named && !credited.some((x) => x.article.id === article.id && x.role === c.role)) {
        credited.push({ article, role: c.role, label: c.label })
      }
    }
  }

  const { upcoming, past, undated } = orderEvents(speaking)
  return { written, credited, taught, events: [...[...upcoming].reverse(), ...past, ...undated] }
}

/** Published `community` articles a person wrote or is credited on, as this reader may read them. */
export const getCommunityWriting = async (
  payload: Payload,
  personId: number,
  locale: Locale,
  user: User,
): Promise<Article[]> => {
  const { docs } = await payload.find({
    collection: 'articles',
    where: {
      and: [
        { tier: { equals: 'community' } },
        { _status: { equals: 'published' } },
        {
          or: [
            { authors: { in: [personId] } },
            { 'translation.original_authors': { in: [personId] } },
            { 'credits.people': { in: [personId] } },
          ],
        },
      ],
    },
    sort: '-published_date',
    locale,
    fallbackLocale: otherLocale(locale),
    overrideAccess: false,
    user,
    depth: 2,
    limit: 100,
  })
  return docs
}

export type FellowCourse = {
  slug: string
  title: string
  season: string | null
  year: number | null
  start: string
}
export type Fellow = {
  id: number
  slug: string
  name: string
  photo?: { url: string; alt: string; focalX?: number | null; focalY?: number | null }
  /** The bio as plain text, in the site language (or its own). */
  bio: string
  /** What they taught here, newest first. */
  courses: FellowCourse[]
}

/**
 * CILAS's fellows: everyone who taught a published course, the most recent
 * teachers first, each with the courses they taught.
 */
export const getFellows = async (payload: Payload, locale: Locale): Promise<Fellow[]> => {
  const { docs } = await payload.find({
    collection: 'courses',
    where: { and: [{ tier: { equals: 'public' } }, { _status: { equals: 'published' } }] },
    depth: 2,
    joins: false,
    pagination: false,
    select: { title: true, slug: true, fellows: true, cycle: true, first_day: true },
    populate: {
      people: { name: true, slug: true, photo: true, bio: true },
      media: mediaPopulate,
      cycles: { season: true, start_year: true, start_date: true },
    },
    locale,
    fallbackLocale: otherLocale(locale),
    overrideAccess: false,
  })

  const fellows = new Map<number, Fellow>()
  for (const c of docs) {
    const cycle = typeof c.cycle === 'object' && c.cycle ? c.cycle : null
    const course: FellowCourse = {
      slug: c.slug ?? String(c.id),
      title: c.title,
      season: cycle?.season ?? null,
      year: cycle?.start_year ?? null,
      // Days: the first meeting's, else the cycle's.
      start: c.first_day ?? cycle?.start_date?.slice(0, 10) ?? `${cycle?.start_year ?? 0}`,
    }
    for (const f of c.fellows ?? []) {
      if (typeof f !== 'object' || !f?.slug) continue
      const known = fellows.get(f.id)
      if (known) {
        known.courses.push(course)
        continue
      }
      fellows.set(f.id, { ...cardOf(f), courses: [course] })
    }
  }
  const latest = (f: Fellow) => f.courses.reduce((m, c) => (c.start > m ? c.start : m), '')
  return [...fellows.values()]
    .map((f) => ({ ...f, courses: f.courses.sort((a, b) => b.start.localeCompare(a.start)) }))
    .sort((a, b) => latest(b).localeCompare(latest(a)) || a.name.localeCompare(b.name))
}

type PersonCard = Pick<Fellow, 'id' | 'slug' | 'name' | 'photo' | 'bio'>

const cardOf = (p: Person): PersonCard => {
  const photo = typeof p.photo === 'object' && p.photo?.url ? p.photo : null
  return {
    id: p.id,
    slug: p.slug ?? String(p.id),
    name: p.name,
    ...(photo ? { photo: mediaCover(photo, p.name) } : {}),
    bio: p.bio ? plainText({ data: p.bio }).replace(/\s+/g, ' ').trim() : '',
  }
}

const personPopulate = {
  people: { name: true, slug: true, photo: true, bio: true },
  media: mediaPopulate,
} as const

export type CilasianPlace = { role: string; title: string | null; programme: string | null }
export type Cilasian = PersonCard & { places: CilasianPlace[] }

/**
 * CILASians: everyone with a place in a programme's community — students
 * and resident fellows of each Bridge cohort — the newest cohort first.
 * Programmes are drafts until someone confirms their years, but their
 * titles are the archive's own, so they are named here.
 */
export const getCilasians = async (payload: Payload, locale: Locale): Promise<Cilasian[]> => {
  const { docs } = await payload.find({
    collection: 'memberships',
    // The read skips access for the draft programmes' titles, so hidden
    // people (accepted applicants) are left out here.
    where: { 'person.visible': { equals: true } },
    depth: 2,
    pagination: false,
    populate: { ...personPopulate, programmes: { title: true } },
    locale,
    fallbackLocale: otherLocale(locale),
    overrideAccess: true,
  })
  const people = new Map<number, Cilasian>()
  for (const m of docs) {
    if (typeof m.person !== 'object' || !m.person) continue
    const programme = typeof m.programme === 'object' && m.programme ? m.programme.title : null
    const place = { role: m.role, title: m.title ?? null, programme }
    const known = people.get(m.person.id)
    if (known) known.places.push(place)
    else people.set(m.person.id, { ...cardOf(m.person), places: [place] })
  }
  const newest = (c: Cilasian) =>
    c.places
      .map((p) => p.programme ?? '')
      .sort()
      .at(-1) ?? ''
  return [...people.values()]
    .map((c) => ({
      ...c,
      places: c.places.sort((a, b) => (b.programme ?? '').localeCompare(a.programme ?? '')),
    }))
    .sort((a, b) => newest(b).localeCompare(newest(a)) || a.name.localeCompare(b.name))
}

export type GovernanceMember = PersonCard & {
  role: 'advisor' | 'trustee'
  title: string | null
  boardRole: string | null
  advisesOn: string | null
  termFrom: number | null
  termTo: number | null
}

/** The advisors and trustees, in the order an editor gave them. */
export const getGovernance = async (
  payload: Payload,
  locale: Locale,
): Promise<GovernanceMember[]> => {
  const { docs } = await payload.find({
    collection: 'governance',
    depth: 2,
    pagination: false,
    sort: ['order', 'createdAt'],
    populate: personPopulate,
    locale,
    fallbackLocale: otherLocale(locale),
    overrideAccess: false,
  })
  return docs.flatMap((g) =>
    typeof g.person === 'object' && g.person
      ? [
          {
            ...cardOf(g.person),
            role: g.role,
            title: g.title ?? null,
            boardRole: g.board_role ?? null,
            advisesOn: g.advises_on ?? null,
            termFrom: g.term_from ?? null,
            termTo: g.term_to ?? null,
          },
        ]
      : [],
  )
}

export type GovernanceRole = Omit<GovernanceMember, keyof PersonCard>
export type MembershipRole = {
  role: 'student' | 'residential_fellow' | 'visiting_fellow'
  title: string | null
  /** The programme's title, such as "Bridge 2019–2020". */
  programme: string | null
}
export type Affiliations = { governance: GovernanceRole[]; memberships: MembershipRole[] }

/**
 * A person's places at CILAS beyond their work: their governance terms and
 * their programme memberships, the newest programme first.
 */
export const getPersonAffiliations = async (
  payload: Payload,
  personId: number,
  locale: Locale,
): Promise<Affiliations> => {
  const read = { locale, fallbackLocale: otherLocale(locale), pagination: false } as const
  const [governance, memberships] = await Promise.all([
    payload.find({
      collection: 'governance',
      where: { person: { equals: personId } },
      depth: 0,
      sort: ['order', 'createdAt'],
      overrideAccess: false,
      ...read,
    }),
    // As getCilasians: the read skips access for the draft programmes'
    // titles. The caller found the person as a visitor, so they are visible.
    payload.find({
      collection: 'memberships',
      where: { person: { equals: personId } },
      depth: 1,
      populate: { programmes: { title: true } },
      overrideAccess: true,
      ...read,
    }),
  ])
  return {
    governance: governance.docs.map((g) => ({
      role: g.role,
      title: g.title ?? null,
      boardRole: g.board_role ?? null,
      advisesOn: g.advises_on ?? null,
      termFrom: g.term_from ?? null,
      termTo: g.term_to ?? null,
    })),
    memberships: memberships.docs
      .map((m) => ({
        role: m.role,
        title: m.title ?? null,
        programme: typeof m.programme === 'object' && m.programme ? m.programme.title : null,
      }))
      .sort((a, b) => (b.programme ?? '').localeCompare(a.programme ?? '')),
  }
}
