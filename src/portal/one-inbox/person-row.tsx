'use client'

import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'

import { Avatar } from '@/components/arc/avatar/avatar'
import { PersonHover } from '@/components/space/person-hover'
import { personAvatarSeed } from '@/lib/avatar'
import type { PersonCard } from '@/lib/space-members'

import type { ItemOwner } from './types'
import styles from './reviewer-rows.module.css'

/** The face of an owner or a reviewer: their photo, else their CILAS avatar, else initials. */
export const faceOf = ({ name, person }: ItemOwner) => ({
  name,
  src: person?.photo ?? undefined,
  fallbackSeed: person ? personAvatarSeed(person.id) : undefined,
})

/** The card of an owner or a reviewer, with their role in the reader's words. */
export const usePersonCard = () => {
  const t = useTranslations('Portal.oneInbox.reviewers.roles')
  return ({ name, role, person }: ItemOwner): PersonCard => ({
    ...(person ?? { id: 0, name, photo: null, bio: null, links: [], href: null }),
    role: role ? t(role) : '',
  })
}

/**
 * One owner or reviewer on two lines: the whole name; below, the role and
 * `status`. Hover or focus opens their card. `action` sits beside the trigger,
 * never inside it.
 */
export function PersonRow({
  member,
  status,
  action,
}: {
  member: ItemOwner
  status?: ReactNode
  action?: ReactNode
}): React.JSX.Element {
  const card = usePersonCard()(member)
  return (
    <div className={styles.row}>
      <PersonHover person={card}>
        <button type="button" className={styles.person}>
          <Avatar {...faceOf(member)} size="sm" aria-hidden="true" />
          <span className={styles.text}>
            <bdi className={styles.name}>{member.name}</bdi>
            {(card.role || status) && (
              <span className={styles.metaLine}>
                {card.role && <span className={styles.role}>{card.role}</span>}
                {status}
              </span>
            )}
          </span>
        </button>
      </PersonHover>
      {action}
    </div>
  )
}

export function OwnerRows({ owners }: { owners: ItemOwner[] }): React.JSX.Element {
  return (
    <ul className={styles.list}>
      {owners.map((owner, index) => (
        <li key={`${index}:${owner.name}`}>
          <PersonRow member={owner} />
        </li>
      ))}
    </ul>
  )
}
