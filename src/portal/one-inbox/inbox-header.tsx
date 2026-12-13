import { Keyboard } from 'lucide-react'
import { useTranslations } from 'next-intl'

import { Button } from '@/components/arc/button/button'
import { ChipGroup } from '@/components/arc/chip-group/chip-group'

import { PortalPageHeader } from '@/portal/lists/page-header'

import { shownTypes, type RowType } from './thread-model'
import styles from './one-inbox.module.css'

/**
 * The Inbox's page header, one row: the path, the counts, the types as chips with
 * their counts, and the Keys button. A type with no item shows no chip, unless it is
 * the one on. On one pane the Inbox's container query hides the chips and the Keys
 * button (one-inbox.module.css): the types are in the Sort menu of the list, and the
 * keyboard help is for a wider Inbox.
 */
export function InboxHeader({
  type,
  counts,
  open,
  unread,
  onType,
  onKeys,
  onKeysIntent,
}: {
  type: RowType | null
  counts: Record<RowType, number>
  open: number
  unread: number
  onType: (type: RowType | null) => void
  onKeys: () => void
  onKeysIntent: () => void
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox')
  const shown = shownTypes(counts, type)
  return (
    <PortalPageHeader
      title={t('title')}
      meta={t('headerMeta', { open, unread })}
      filters={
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
      }
      actions={
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className={styles.keys}
          aria-label={t('keys')}
          aria-keyshortcuts="?"
          onClick={onKeys}
          onPointerEnter={onKeysIntent}
          onPointerDown={onKeysIntent}
          onFocus={onKeysIntent}
        >
          <Keyboard size={16} strokeWidth={1.75} aria-hidden="true" />
        </Button>
      }
    />
  )
}
