import { Send } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { Ref } from 'react'

import { Button } from '@/components/arc/button/button'
import { ShortcutKeys } from '@/components/arc/kbd/kbd'
import { MESSAGE_MAX_LENGTH } from '@/lib/message-length'

import styles from './thread.module.css'

/**
 * The message box and Send, in one card. It sends words only; every decision is
 * in Details. Send waits for words. The placeholder says who reads them.
 */
export function ThreadComposer({
  ref,
  to,
  first,
  value,
  failed,
  onChange,
  onSend,
}: {
  ref?: Ref<HTMLTextAreaElement>
  /** Who reads the message. */
  to: string
  /** No message has been written yet: the placeholder says this is the first. */
  first: boolean
  value: string
  /** The last message did not save: its words are back in the box. */
  failed: boolean
  onChange: (value: string) => void
  onSend: () => void
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox.composer')
  const empty = value.trim() === ''
  return (
    <form
      className={styles.composer}
      onSubmit={(event) => {
        event.preventDefault()
        if (!empty) onSend()
        event.currentTarget.querySelector('textarea')?.focus()
      }}
    >
      {failed && (
        <p className={styles.sendError} role="alert">
          {t('failed')}
        </p>
      )}
      <div className={styles.card}>
        <textarea
          ref={ref}
          className={styles.messageBox}
          aria-label={t('label', { name: to })}
          placeholder={t(first ? 'first' : 'placeholder', { name: to })}
          rows={2}
          dir="auto"
          maxLength={MESSAGE_MAX_LENGTH}
          value={value}
          data-inbox-focus="composer"
          aria-keyshortcuts="Control+Enter Meta+Enter"
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            // An input method uses Enter to finish a word: that is not a send.
            if (event.nativeEvent.isComposing) return
            if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey)) return
            event.preventDefault()
            event.currentTarget.form?.requestSubmit()
          }}
        />
        <div className={styles.cardFoot}>
          <span className={styles.hint} aria-hidden="true">
            <ShortcutKeys shortcut="Ctrl+Enter" size="sm" />
          </span>
          <Button type="submit" variant="secondary" size="sm" disabled={empty}>
            <Send className={styles.sendIcon} size={16} aria-hidden="true" />
            {t('send')}
          </Button>
        </div>
      </div>
    </form>
  )
}
