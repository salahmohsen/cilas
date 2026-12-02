'use client'

import { useTranslations } from 'next-intl'

import { Dialog, DialogContent } from '@/components/arc/dialog/dialog'
import { ShortcutKeys } from '@/components/arc/kbd/kbd'

import styles from './one-inbox.module.css'

const KEYS = [
  { shortcuts: ['J', 'K'], label: 'move' },
  { shortcuts: ['Enter'], label: 'open' },
  { shortcuts: ['Escape'], label: 'back' },
  { shortcuts: ['R'], label: 'message' },
  { shortcuts: ['Ctrl+Enter'], label: 'send' },
  { shortcuts: ['I'], label: 'details' },
  { shortcuts: ['U'], label: 'undo' },
  { shortcuts: ['?'], label: 'help' },
] as const

/** The keys of the Inbox. */
export function KeysDialog({
  open,
  onOpenChange,
  onCloseAutoFocus,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCloseAutoFocus: (event: Event) => void
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox.help')
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={t('title')}
        description={t('scope')}
        closeLabel={t('close')}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <dl className={styles.keyList}>
          {KEYS.map(({ shortcuts, label }) => (
            <div key={label}>
              <dt>
                {shortcuts.map((shortcut) => (
                  <ShortcutKeys key={shortcut} shortcut={shortcut} />
                ))}
              </dt>
              <dd>{t(label)}</dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  )
}
