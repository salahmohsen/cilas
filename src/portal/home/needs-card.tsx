import { ListChecks } from 'lucide-react'
import { useTranslations } from 'next-intl'

import { EmptyState } from '@/components/arc/empty-state/empty-state'
import { NeedList } from '@/portal/needs/need-list'
import type { NeedsResult } from '@/portal/needs/sources'

import styles from './home.module.css'

/** Past this many rows, Needs you groups them by kind. */
const GROUP_ABOVE = 5

export function NeedsCard({ result }: { result: NeedsResult }) {
  const t = useTranslations('Portal')
  return (
    <NeedList
      result={result}
      group={result.rows.length > GROUP_ABOVE}
      empty={
        <div className={styles.free}>
          <EmptyState
            title={t('needs.empty')}
            description={t('home.needsEmptyHint')}
            icon={<ListChecks width={24} height={24} strokeWidth={1.5} />}
          />
        </div>
      }
    />
  )
}
