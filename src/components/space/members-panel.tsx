'use client'

import { personAvatarSeed } from '@/lib/avatar'

import { useDeferredValue, useRef, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'

import { Avatar } from '@/components/arc/avatar/avatar'
import { Drawer, DrawerContent } from '@/components/arc/drawer/drawer'
import { SearchField } from '@/components/arc/search-field/search-field'
import { Tooltip } from '@/components/arc/tooltip/tooltip'
import coverStyles from '@/components/cover.module.css'
import { localeOf } from '@/i18n/routing'
import { localDigits } from '@/lib/digits'

import { PersonHover } from './person-hover'
import type { PersonCard } from '@/lib/space-members'
import styles from './space.module.css'

/** Faces on the button before the "+N". */
const FACES = 3

/**
 * Who belongs (spec §1), in the space's head: a few faces on one button that
 * opens the full list in a drawer. Members see names and photos only, never email (spec §1, People).
 */
export function MembersPanel({
  members,
  viewerId,
}: {
  /** Fellows first, then by name. */
  members: PersonCard[]
  viewerId: number | null
}) {
  const t = useTranslations('Spaces')
  const locale = useLocale()
  const button = useRef<HTMLButtonElement>(null)
  const count = t('membersCount', { count: members.length })
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const needle = useDeferredValue(query).trim().toLocaleLowerCase()
  const shown = needle
    ? members.filter((m) => m.name.toLocaleLowerCase().includes(needle))
    : members
  return (
    <>
      <Tooltip content={count} describes={false}>
        <button
          ref={button}
          type="button"
          className={styles.headFaces}
          aria-label={count}
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
        >
          {members.slice(0, FACES).map((member) => (
            <Avatar
              key={member.id}
              fallbackSeed={personAvatarSeed(member.id)}
              name={member.name}
              src={member.photo ?? undefined}
              size="sm"
            />
          ))}
          {members.length > FACES && (
            <span
              className={`${styles.headMoreFaces} ${coverStyles.glass}`}
              dir="ltr"
              data-rest={`+${localDigits(members.length - FACES, localeOf(locale))}`}
            />
          )}
        </button>
      </Tooltip>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent
          title={t('members')}
          description={count}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            button.current?.focus()
          }}
        >
          <div className={styles.column}>
            <SearchField
              label={t('searchMembers')}
              labelHidden
              placeholder={t('searchMembers')}
              value={query}
              onValueChange={setQuery}
              clearLabel={t('clearSearch')}
            />
            {shown.length === 0 ? (
              <p className={styles.meta}>{t('noMemberMatch')}</p>
            ) : (
              <ul className={styles.people}>
                {shown.map((m) => (
                  <li key={m.id} className={styles.person}>
                    <Avatar
                      fallbackSeed={personAvatarSeed(m.id)}
                      name={m.name}
                      src={m.photo ?? undefined}
                      size="md"
                    />
                    <span className={styles.rowText}>
                      <span className={styles.personName}>
                        <PersonHover person={m}>
                          <button type="button" className={styles.authorButton}>
                            <bdi>{m.name}</bdi>
                          </button>
                        </PersonHover>
                        {m.id === viewerId && <span className={styles.meta}>{t('you')}</span>}
                      </span>
                      <span className={styles.meta}>{m.role}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </DrawerContent>
      </Drawer>
    </>
  )
}
