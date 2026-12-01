import { Bell } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { PORTAL_PATH } from '@/lib/portal-path'

import { EmptyState } from '@/components/arc/empty-state/empty-state'
import buttonStyles from '@/components/arc/button/button.module.css'
import { Link } from '@/i18n/navigation'
import type { StoredNotification } from '@/lib/realtime/events'
import { LatestList } from '@/portal/needs/latest-list'
import styles from './home.module.css'

export function LatestCard({ rows }: { rows: StoredNotification[] }) {
  const home = useTranslations('Portal.home')
  const latest = useTranslations('Portal.latest')
  const openInbox = (
    <Link
      href={`${PORTAL_PATH}/inbox`}
      className={`${buttonStyles.button} ${buttonStyles.secondary} ${buttonStyles.md} ${styles.action}`}
    >
      {home('openInbox')}
    </Link>
  )
  return (
    <section aria-labelledby="home-latest" className={styles.section} data-latest>
      <h2 id="home-latest" className={styles.heading}>
        {latest('heading')}
      </h2>
      {rows.length ? (
        <>
          <LatestList page={{ rows, pages: 1, more: null }} focus={false} />
          {openInbox}
        </>
      ) : (
        <div className={styles.free}>
          <EmptyState
            title={home('latestEmpty')}
            description={home('latestEmptyHint')}
            icon={<Bell width={24} height={24} strokeWidth={1.5} />}
            action={openInbox}
          />
        </div>
      )}
    </section>
  )
}
