'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useCallback } from 'react'

import { useToastStack } from '@/components/arc/toast-stack/toast-stack'
import { useNotificationFeed } from '@/components/use-notification-feed'
import type { Locale } from '@/i18n/routing'
import { resolveNotificationLink } from '@/lib/document-href'
import { isNotificationKind, NOTIFICATION_KINDS } from '@/lib/notification-kinds'
import { isQuietHere, markRead, noteText } from '@/lib/notifications-client'
import type { ClientNotificationEvent } from '@/lib/realtime/events'

/**
 * Shows the toast of a live notification event: for a new row only, and not in
 * the tab that caused it or that shows its thread. "Open" reads it and goes there.
 */
export function useNotificationToast() {
  const t = useTranslations('Notifications')
  const locale = useLocale() as Locale
  const { toast } = useToastStack()
  return useCallback(
    (event: ClientNotificationEvent) => {
      const note = event.doc
      if (event.op !== 'created' || !note || isQuietHere(event)) return
      const { label, detail } = noteText(note, (kind) => t(`kinds.${kind}`))
      const href = resolveNotificationLink(note, locale)
      toast({
        type: isNotificationKind(note.kind) ? NOTIFICATION_KINDS[note.kind].tone : 'info',
        title: label,
        description: detail,
        action: href
          ? {
              label: t('open'),
              onClick: () => {
                void markRead(note.id, true, { keepalive: true })
                window.location.assign(href)
              },
            }
          : undefined,
      })
    },
    [locale, t, toast],
  )
}

const nothingToLoad = () => {}

/** The live toasts alone, for a signed-in layout with no bell. */
export function NotificationToasts(): null {
  useNotificationFeed({ load: nothingToLoad, onEvent: useNotificationToast() })
  return null
}
