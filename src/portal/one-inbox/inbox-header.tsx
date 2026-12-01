import { Keyboard } from 'lucide-react'
import { useTranslations } from 'next-intl'

import { Button } from '@/components/arc/button/button'
import { ChipGroup } from '@/components/arc/chip-group/chip-group'
import { Tooltip } from '@/components/arc/tooltip/tooltip'

import { shownTypes, type RowType } from './thread-model'
import styles from './one-inbox.module.css'

/**
 * The page header, one row as in Arc: the types, as chips with their counts, then
 * the Keys button. A type with no item shows no chip, unless it is the one on.
 * The page title opens the row, then the types, then the preview badge and the Keys button.
 * With `compact` (one pane, a phone) the chips and the Keys button are not rendered: the
 * types are in the Sort menu of the list, and the keyboard help is for a wider Inbox.
 */
export function InboxHeader({
  type,
  counts,
  onType,
  onKeys,
  onKeysIntent,
  compact,
}: {
  type: RowType | null
  counts: Record<RowType, number>
  onType: (type: RowType | null) => void
  onKeys: () => void
  onKeysIntent: () => void
  compact: boolean
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox')
  const shown = shownTypes(counts, type)
  return (
    <header className={styles.head}>
      <h1 className={styles.title}>{t('title')}</h1>
      <p className="sr-only">{t('preview')}</p>
      {!compact && (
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
      )}
      <div className={styles.headEnd}>
        <Tooltip content={t('preview')} describes={false}>
          <button type="button" className={styles.previewBadge}>
            {t('previewShort')}
          </button>
        </Tooltip>
        {!compact && (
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
        )}
      </div>
    </header>
  )
}
