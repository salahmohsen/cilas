import { Send } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState, type Ref } from 'react'

import { Button } from '@/components/arc/button/button'
import { Textarea } from '@/components/arc/textarea/textarea'

import styles from './thread.module.css'

/** The message box and Send. It sends words only; every decision is in Details. */
export function ThreadComposer({
  ref,
  to,
  value,
  onChange,
  onSend,
}: {
  ref?: Ref<HTMLTextAreaElement>
  /** Who reads the message. */
  to: string
  value: string
  onChange: (value: string) => void
  onSend: () => void
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox.composer')
  const [empty, setEmpty] = useState(false)
  return (
    <form
      className={styles.composer}
      onSubmit={(event) => {
        event.preventDefault()
        const blank = value.trim() === ''
        setEmpty(blank)
        if (!blank) onSend()
        event.currentTarget.querySelector('textarea')?.focus()
      }}
    >
      <div className={styles.field}>
        <Textarea
          ref={ref}
          label={t('label', { name: to })}
          error={empty ? t('empty') : undefined}
          className={styles.messageBox}
          rows={1}
          dir="auto"
          value={value}
          data-inbox-focus="composer"
          aria-keyshortcuts="Control+Enter Meta+Enter"
          onChange={(event) => {
            setEmpty(false)
            onChange(event.target.value)
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey)) return
            event.preventDefault()
            event.currentTarget.form?.requestSubmit()
          }}
        />
      </div>
      <Button type="submit" variant="secondary" className={styles.send} aria-label={t('send')}>
        <Send className={styles.sendIcon} size={18} strokeWidth={1.75} aria-hidden="true" />
      </Button>
    </form>
  )
}
