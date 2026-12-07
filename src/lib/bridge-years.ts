import { registrationStatus, type Registration } from '@/lib/registration'
import { richTextHasContent } from '@/lib/rich-text-content'

/** A Bridge cohort's slug: `bridge-programme-2025-2026`, with a city after it when not Cairo. */
const COHORT_SLUG = /^bridge-programme-(\d{4})-(\d{4})(?:-(.+))?$/

/** The years and city a Bridge cohort's slug encodes; null for a slug that names no cohort. */
export const bridgeYearOf = (slug: string) => {
  const [, start, end, place] = COHORT_SLUG.exec(slug) ?? []
  return start && end
    ? { start: Number(start), span: `${start}-${end}`, place: place ?? null }
    : null
}

/**
 * The Bridge cohorts among `programmes`, latest first: by the year they start,
 * then Cairo before another city. A programme whose slug names no cohort (a
 * test leftover) is not a year of the programme, so it is left out.
 */
export const sortBridgeYears = <T extends { slug?: string | null }>(programmes: readonly T[]) =>
  programmes
    .flatMap((p) => {
      const year = p.slug ? bridgeYearOf(p.slug) : null
      return year ? [{ p, year }] : []
    })
    .sort(
      (a, b) =>
        b.year.start - a.year.start ||
        Number(a.year.place !== null) - Number(b.year.place !== null) ||
        (a.year.place ?? '').localeCompare(b.year.place ?? ''),
    )
    .map(({ p }) => p)

/**
 * A year with something to show: a published course, an overview, or open
 * registration. An empty year stays out of the year list until an editor
 * gives it one of these.
 */
export const isPopulatedBridgeYear = (
  year: { courses: number; overview?: unknown; registration?: Registration | null },
  now: Date = new Date(),
) =>
  year.courses > 0 ||
  richTextHasContent(year.overview) ||
  registrationStatus(year.registration, now) === 'open'

/** An editor's note about the record ("Unverified year: …"), which the public page never shows. */
const EDITOR_NOTE = /^unverified year\b/i

/** A note as the public may read it: null when empty or an editor's note. */
export const publicNote = (note: string | null | undefined) => {
  const text = note?.trim()
  return text && !EDITOR_NOTE.test(text) ? text : null
}
