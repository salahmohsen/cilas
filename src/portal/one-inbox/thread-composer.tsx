import { Lock, Send } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useId, type Ref } from 'react'

import { Button } from '@/components/arc/button/button'
import { ShortcutKeys } from '@/components/arc/kbd/kbd'
import { ToggleStrip } from '@/components/sdk/toggle-strip'
import { MESSAGE_MAX_LENGTH } from '@/lib/message-length'

import styles from './thread.module.css'

/**
 * The message box and Send, in one card. It sends words only; every decision is
 * in Details. Send waits for words. The placeholder says who reads them. A
 * viewer who may write internal notes (`notes`) gets a Reply | Internal note switch: in
 * Note mode the card turns amber, and only admins and reviewers read the words.
 */
export function ThreadComposer({
  ref,
  to,
  first,
  value,
  failed,
  notes,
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
  /** The Reply | Note switch. `null`: the viewer writes replies only, and sees no switch. */
  notes: { on: boolean; onChange: (on: boolean) => void } | null
  onChange: (value: string) => void
  onSend: () => void
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox.composer')
  const modeLabel = useId()
  const empty = value.trim() === ''
  const note = notes?.on ?? false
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
      <div className={styles.card} data-mode={note ? 'note' : 'reply'}>
        {notes && (
          <div className={styles.modeBar}>
            <span id={modeLabel} className="sr-only">
              {t('mode')}
            </span>
            <ToggleStrip
              look="segmented"
              labelledBy={modeLabel}
              value={note ? 'note' : 'reply'}
              onValueChange={(next) => notes.onChange(next === 'note')}
              items={[
                { value: 'reply', content: t('reply') },
                { value: 'note', content: t('note') },
              ]}
            />
          </div>
        )}
        <textarea
          ref={ref}
          className={styles.messageBox}
          aria-label={note ? t('noteLabel') : t('label', { name: to })}
          placeholder={
            note ? t('notePlaceholder') : t(first ? 'first' : 'placeholder', { name: to })
          }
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
            {note ? (
              <Lock size={16} aria-hidden="true" />
            ) : (
              <Send className={styles.sendIcon} size={16} aria-hidden="true" />
            )}
            {note ? t('addNote') : t('send')}
          </Button>
        </div>
      </div>
    </form>
  )
}

/** In place of the composer, for a viewer who reads a closed review and writes nothing. */
export function ReadOnlyNote(): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox.composer')
  return (
    <div className={styles.composer}>
      <p className={styles.readOnly} role="note">
        <Lock size={14} aria-hidden="true" />
        {t('readOnly')}
      </p>
    </div>
  )
}
