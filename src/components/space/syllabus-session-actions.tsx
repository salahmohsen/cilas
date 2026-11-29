'use client'

import { useRouter } from 'next/navigation'

import { useSessionActions, type ActionSession } from './session-actions'
import { openSession, sessionTriggerProps } from './session-drawer-host'
import styles from './space.module.css'

/** A syllabus row's actions on its session: the session drawer's own bar. Edit opens the drawer on the form. */
export function SyllabusSessionActions({ session }: { session: ActionSession }) {
  const router = useRouter()
  const actions = useSessionActions({
    session,
    onEdit: () => openSession(session.id, { edit: true }),
    // The pointer or focus on the row already fetches the drawer (sessionTriggerProps).
    onPreloadEdit: () => {},
    onChanged: () => router.refresh(),
  })
  return (
    <div {...sessionTriggerProps}>
      {actions.alerts}
      {actions.bar(`${styles.sessionDrawerActions} ${styles.sessionRowActions}`)}
      {actions.dialogs}
    </div>
  )
}
