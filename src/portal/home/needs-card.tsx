import { ListChecks } from 'lucide-react'
import { useTranslations } from 'next-intl'

import { NeedList } from '@/portal/needs/need-list'
import type { NeedsResult } from '@/portal/needs/sources'

import { TileEmpty } from './tile-empty'

/** Past this many rows, Needs you groups them by kind. */
const GROUP_ABOVE = 5

export function NeedsCard({ result }: { result: NeedsResult }) {
  const t = useTranslations('Portal')
  return (
    <NeedList
      result={result}
      group={result.rows.length > GROUP_ABOVE}
      empty={<TileEmpty icon={ListChecks}>{t('needs.empty')}</TileEmpty>}
    />
  )
}
