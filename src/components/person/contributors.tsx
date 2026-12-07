import { detailPath } from '@/lib/paths'
import { Link } from '@/i18n/navigation'
import type { Media, Person } from '@/payload-types'

export const photoOf = (p: Person): string | undefined =>
  typeof p.photo === 'object' && p.photo ? ((p.photo as Media).url ?? undefined) : undefined

export function PersonLink({ person, className }: { person: Person; className?: string }) {
  return (
    <Link
      className={className ?? 'underline-offset-4 hover:underline'}
      href={detailPath('people', String(person.slug))}
    >
      {person.name}
    </Link>
  )
}
