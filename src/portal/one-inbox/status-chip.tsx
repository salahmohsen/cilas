import {
  CircleCheck,
  CircleX,
  MessageCircle,
  PenLine,
  Send,
  Trash2,
  Undo2,
  type LucideIcon,
} from 'lucide-react'
import { useTranslations } from 'next-intl'

import { QuietTag } from '@/portal/lists/status-tags'

import type { ItemStatus } from './types'

const STATUS_ICONS: Record<ItemStatus, LucideIcon> = {
  sent: Send,
  edits: PenLine,
  discussion: MessageCircle,
  removal: Trash2,
  published: CircleCheck,
  declined: CircleX,
  removed: Trash2,
  withdrawn: Undo2,
}

/** The status of an item as one quiet tag. Only a removal asks for attention, in its icon's colour. */
export function StatusChip({ status }: { status: ItemStatus }): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox.status')
  const Icon = STATUS_ICONS[status]
  return (
    <QuietTag
      tone={status === 'removal' ? 'warning' : 'neutral'}
      icon={<Icon size={12} strokeWidth={2} aria-hidden="true" />}
      data-status={status}
    >
      {t(status)}
    </QuietTag>
  )
}
