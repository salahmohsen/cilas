'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'

import { SAMPLE_DASHBOARD_PATH } from '@/lib/session-review-paths'
import type { OwnerMoveResult } from '@/lib/owner-moves'

import { OneInbox } from './one-inbox'
import type { InboxData, SessionRequest } from './types'
import styles from './session-request-pane.module.css'

/** The Inbox writes nothing from this page: its messages and read marks go nowhere. */
const nowhere: typeof fetch = async () => new Response(null, { status: 204 })
const refused = async (): Promise<OwnerMoveResult> => ({ ok: false, reason: 'refused' })

type Decided = Pick<SessionRequest, 'state' | 'note'>

/** The Inbox over sample session requests. A decision changes this page only. */
export function SessionReviewPreview({ data }: { data: InboxData }): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox.sessions')
  const [decided, setDecided] = useState<Record<string, Decided>>({})
  const rows = data.rows.map((row) =>
    row.nature === 'sessions' && decided[row.key]
      ? { ...row, request: { ...row.request, ...decided[row.key] } }
      : row,
  )
  return (
    <>
      <OneInbox
        data={{ ...data, rows }}
        act={refused}
        fetcher={nowhere}
        sessionDecisions={{
          decide: (key, state, note) =>
            setDecided((was) => ({ ...was, [key]: { state, ...(note ? { note } : {}) } })),
          undo: (key) => setDecided(({ [key]: _undone, ...rest }) => rest),
        }}
      />
      {/* Below the Inbox: on a phone the shell draws its mark over the page's first row. */}
      <p className={styles.sample}>
        {t('sample')} <a href={SAMPLE_DASHBOARD_PATH}>{t('calendarPreview')}</a>
      </p>
    </>
  )
}
