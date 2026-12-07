import { localDigits } from '@/lib/digits'
import type { PeoplePageKey, PeoplePages } from '@/lib/people-pages'

/** A person's work on their page, in the order the page shows it. */
export const CONTRIBUTION_KINDS = ['taught', 'written', 'credited', 'events', 'community'] as const
export type ContributionKind = (typeof CONTRIBUTION_KINDS)[number]

/** What a person is at CILAS, in the order their role line names it. */
export const PERSON_ROLES = [
  'fellow',
  'trustee',
  'advisor',
  'cilasian',
  'speaker',
  'author',
] as const
export type PersonRole = (typeof PERSON_ROLES)[number]

/** How much of each kind of work, and which places, a person has: what their roles follow from. */
export type ProfileCounts = Record<ContributionKind, number> & {
  governance: ReadonlyArray<{ role: 'advisor' | 'trustee' }>
  memberships: number
}

const HAS_ROLE: Record<PersonRole, (c: ProfileCounts) => boolean> = {
  fellow: (c) => c.taught > 0,
  trustee: (c) => c.governance.some((g) => g.role === 'trustee'),
  advisor: (c) => c.governance.some((g) => g.role === 'advisor'),
  cilasian: (c) => c.memberships > 0,
  speaker: (c) => c.events > 0,
  author: (c) => c.written > 0,
}

/** A person's roles: a fellow taught, a CILASian has a membership, and so on. */
export const personRoles = (counts: ProfileCounts): PersonRole[] =>
  PERSON_ROLES.filter((role) => HAS_ROLE[role](counts))

/** The people list each role belongs to, most telling first. */
const DIRECTORIES: ReadonlyArray<{ role: PersonRole; page: PeoplePageKey }> = [
  { role: 'fellow', page: 'fellows' },
  { role: 'trustee', page: 'governance' },
  { role: 'advisor', page: 'governance' },
  { role: 'cilasian', page: 'cilasians' },
]

/** The people list a person's page sits under: the first of their roles' lists that is on. */
export const personDirectory = (roles: PersonRole[], on: PeoplePages): PeoplePageKey | null =>
  DIRECTORIES.find(({ role, page }) => roles.includes(role) && on[page])?.page ?? null

/** Whether a person's page has nothing to show beyond their name, bio and photo. */
export const profileIsEmpty = (counts: ProfileCounts): boolean =>
  CONTRIBUTION_KINDS.every((kind) => counts[kind] === 0) &&
  !counts.governance.length &&
  !counts.memberships

/** A governance term: "2016–2020", "Since 2016" (`since` words it), or nothing without a start. */
export const governanceTerm = (
  from: number | null,
  to: number | null,
  locale: string,
  since: (year: number) => string,
): string | null => (from ? (to ? localDigits(`${from}–${to}`, locale) : since(from)) : null)
