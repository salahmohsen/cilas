import { Keyboard } from 'lucide-react'
import { useTranslations } from 'next-intl'

import { Button } from '@/components/arc/button/button'
import { ChipGroup } from '@/components/arc/chip-group/chip-group'
import { Tooltip } from '@/components/arc/tooltip/tooltip'

import { TYPE_FILTERS, type RowType } from './thread-model'
import styles from './one-inbox.module.css'

/**
 * The page header, one row as in Arc: the types, as chips with their counts, then
 * the Keys button. A type with no item shows no chip, unless it is the one on.
 * The page title opens the row, then the types, then the preview badge and the Keys button.
 */
export function InboxHeader({
  type,
  counts,
  onType,
  onKeys,
  onKeysIntent,
}: {
  type: RowType | null
  counts: Record<RowType, number>
  onType: (type: RowType | null) => void
  onKeys: () => void
  onKeysIntent: () => void
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox')
  const shown = TYPE_FILTERS.filter((candidate) => counts[candidate] > 0 || candidate === type)
  return (
    <header className={styles.head}>
      <h1 className={styles.title}>{t('title')}</h1>
      <p className="sr-only">{t('preview')}</p>
      <ChipGroup
        className={styles.types}
        label={t('types.label')}
        options={shown.map((candidate) => ({
          value: candidate,
          label: t('typeChip', { type: t(`types.${candidate}`), n: counts[candidate] }),
        }))}
        multiple={false}
        value={type ? [type] : []}
        onValueChange={([next]) => onType((next as RowType | undefined) ?? null)}
      />
      <div className={styles.headEnd}>
        <Tooltip content={t('preview')} describes={false}>
          <button type="button" className={styles.previewBadge}>
            {t('previewShort')}
          </button>
        </Tooltip>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={t('keys')}
          aria-keyshortcuts="?"
          onClick={onKeys}
          onPointerEnter={onKeysIntent}
          onPointerDown={onKeysIntent}
          onFocus={onKeysIntent}
        >
          <Keyboard size={16} aria-hidden="true" />
        </Button>
      </div>
    </header>
  )
}
