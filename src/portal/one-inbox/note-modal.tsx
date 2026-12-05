'use client'

import { Check, X } from 'lucide-react'
import { useTranslations } from 'next-intl'

import { HoldToConfirm } from '@/components/arc/hold-to-confirm/hold-to-confirm'
import { Textarea } from '@/components/arc/textarea/textarea'
import { ResponsiveDialog } from '@/components/responsive-dialog'

import type { NoteMove } from './thread-model'
import { useSheetLabels } from './use-sheet-labels'
import styles from './details.module.css'

/** What a note is asked for: a move on a thread, or declining a request of session changes. */
export type NoteKind = NoteMove | 'declineSessions'

const LOOKS = {
  decline: { tone: 'danger', icon: <X strokeWidth={1.75} /> },
  declineSessions: { tone: 'danger', icon: <X strokeWidth={1.75} /> },
  keep: { tone: 'accent', icon: <Check strokeWidth={1.75} /> },
} as const satisfies Record<NoteKind, object>

/** Asks for the note of a move that tells the owner no, and sends it on a held press. */
export function NoteModal({
  open,
  move,
  title,
  note,
  onNote,
  onConfirm,
  onOpenChange,
  onCloseAutoFocus,
}: {
  open: boolean
  move: NoteKind
  /** The document the move is about. */
  title: string
  note: string
  onNote: (note: string) => void
  onConfirm: () => void
  onOpenChange: (open: boolean) => void
  onCloseAutoFocus: (event: Event) => void
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox.noteModal')
  const sheetLabels = useSheetLabels()
  const { tone, icon } = LOOKS[move]
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      onCloseAutoFocus={onCloseAutoFocus}
      title={t(`${move}.title`)}
      description={t(`${move}.question`, { title })}
      closeLabel={t('close')}
      sheetLabels={sheetLabels}
    >
      <div className={styles.noteForm}>
        <Textarea
          label={t('note')}
          description={t('needed')}
          required
          autoFocus
          rows={3}
          dir="auto"
          value={note}
          onChange={(event) => onNote(event.target.value)}
        />
        <HoldToConfirm
          key={move}
          label={t(`${move}.hold`)}
          confirmedLabel={t(`${move}.done`)}
          hint={(seconds) => t('hint', { seconds })}
          tone={tone}
          icon={icon}
          disabled={!note.trim()}
          onConfirm={onConfirm}
        />
      </div>
    </ResponsiveDialog>
  )
}
