import { Bell } from 'lucide-react'
import { useTranslations } from 'next-intl'

import buttonStyles from '@/components/arc/button/button.module.css'
import { Link } from '@/i18n/navigation'
import { PORTAL_PATH } from '@/lib/portal-path'
import type { StoredNotification } from '@/lib/realtime/events'
import { LatestList } from '@/portal/needs/latest-list'

import styles from './home.module.css'
import { TileEmpty } from './tile-empty'

export function LatestCard({ rows }: { rows: StoredNotification[] }) {
  const home = useTranslations('Portal.home')
  const latest = useTranslations('Portal.latest')
  return (
    <section aria-labelledby="home-latest" className={styles.section} data-latest>
      <div className={styles.headRow}>
        <h2 id="home-latest" className={styles.heading}>
          {latest('heading')}
        </h2>
        <Link
          href={`${PORTAL_PATH}/inbox`}
          className={`${buttonStyles.button} ${buttonStyles.secondary} ${buttonStyles.sm}`}
        >
          {home('openInbox')}
        </Link>
      </div>
      {rows.length ? (
        <LatestList rows={rows} />
      ) : (
        <TileEmpty icon={Bell}>{home('latestEmpty')}</TileEmpty>
      )}
    </section>
  )
}
