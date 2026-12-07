'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useCallback, useState } from 'react'
import { isYesterday } from 'date-fns'

import {
  NotificationCenter,
  type NotificationItem,
} from '@/components/arc/notification-center/notification-center'
import { NOTIFICATION_GLYPHS } from '@/components/notification-glyphs'
import { useNotificationToast } from '@/components/notification-toasts'
import type { Locale } from '@/i18n/routing'
import { localDigits } from '@/lib/digits'
import { resolveNotificationLink } from '@/lib/document-href'
import { unreadCount } from '@/lib/unread-count'
import { isNotificationKind, NOTIFICATION_KINDS } from '@/lib/notification-kinds'
import {
  dismiss,
  loadNotifications,
  markRead as saveRead,
  noteText,
} from '@/lib/notifications-client'
import type { ClientNotificationEvent, StoredNotification } from '@/lib/realtime/events'
import { useNotificationFeed } from '@/components/use-notification-feed'

const LIMIT = 20

/**
 * The signed-in account's notifications on the site (Arc's notification
 * center), the same ones as the admin's bell (src/collections/Notifications.ts):
 * marking one read here marks it there. Changes arrive live from the tab's
 * stream (src/lib/realtime/stream-client.ts); a new one also shows a toast,
 * except in the tab whose action caused it. It loads again when the stream
 * comes back after a gap and when the tab comes back into view.
 */
export function SiteNotifications() {
  const t = useTranslations('Notifications')
  const locale = useLocale() as Locale
  const notify = useNotificationToast()
  const [items, setItems] = useState<NotificationItem[] | null>(null)

  /** The age in the fewest letters, in the page's language and digits: "5m", "٥ د", "Yesterday". */
  const relativeTime = useCallback(
    (date: Date) => {
      const minutes = Math.floor((Date.now() - date.getTime()) / 60_000)
      if (minutes < 1) return t('age.now')
      if (minutes < 60) return t('age.minutes', { n: minutes })
      if (isYesterday(date)) return t('age.yesterday')
      if (minutes < 1440) return t('age.hours', { n: Math.floor(minutes / 60) })
      return t('age.days', { n: Math.floor(minutes / 1440) })
    },
    [t],
  )

  const toItem = useCallback(
    (n: StoredNotification): NotificationItem => {
      const kind = isNotificationKind(n.kind) ? NOTIFICATION_KINDS[n.kind] : null
      const { label, detail } = noteText(n, (k) => t(`kinds.${k}`))
      return {
        id: String(n.id),
        title: label,
        description: detail,
        actor:
          n.actor_name || n.actor_photo
            ? { name: n.actor_name ?? '', photo: n.actor_photo ?? '' }
            : undefined,
        icon: kind ? NOTIFICATION_GLYPHS[kind.icon] : undefined,
        time: relativeTime(new Date(n.createdAt)),
        read: Boolean(n.read_at),
        tone: kind?.tone,
        href: resolveNotificationLink(n, locale) ?? undefined,
      }
    },
    [locale, relativeTime, t],
  )

  const load = useCallback(async () => {
    const docs = await loadNotifications(LIMIT)
    if (docs) setItems(docs.map(toItem))
  }, [toItem])

  const markRead = useCallback(
    (item: NotificationItem, read: boolean) => void saveRead(item.id, read),
    [],
  )

  const onEvent = useCallback(
    (event: ClientNotificationEvent) => {
      const id = String(event.id)
      if (event.op === 'deleted') {
        setItems((list) => list?.filter((item) => item.id !== id) ?? list)
        return
      }
      // Too big for one database message: the row comes from the API instead.
      if (!event.doc) return void load()
      const item = toItem(event.doc)
      if (event.op === 'updated') {
        setItems((list) => list?.map((entry) => (entry.id === id ? item : entry)) ?? list)
        return
      }
      setItems((list) => [item, ...(list ?? []).filter((entry) => entry.id !== id)].slice(0, LIMIT))
      notify(event)
    },
    [load, notify, toItem],
  )

  useNotificationFeed({ load, onEvent })

  if (!items) return null

  return (
    <NotificationCenter
      label={t('label')}
      notifications={items}
      onDismiss={(item) => void dismiss(item.id)}
      onOpenItem={(item) => markRead(item, true)}
      onReadChange={markRead}
      text={{
        summary: (n) => t('summary', { count: n, shown: localDigits(n, locale) }),
        caughtUp: t('caughtUp'),
        close: t('close'),
        show: t('show'),
        all: t('all'),
        unread: t('unread'),
        allNotifications: t('allNotifications'),
        unreadNotifications: t('unreadNotifications'),
        markAllRead: t('markAllRead'),
        unreadSuffix: t('unreadSuffix'),
        showDetails: t('showDetails'),
        hideDetails: t('hideDetails'),
        details: t('details'),
        markRead: t('markRead'),
        markUnread: t('markUnread'),
        dismiss: t('dismiss'),
        open: t('open'),
        nothingUnread: t('nothingUnread'),
        allClear: t('allClear'),
        seenEvery: t('seenEvery'),
        newAppear: t('newAppear'),
        viewAll: t('viewAll'),
        read: t('read'),
        clearRead: t('clearRead'),
        unreadCount: (n) =>
          unreadCount(n, locale, {
            some: (values) => t('triggerUnread', values),
            many: (values) => t('triggerUnreadMany', values),
          }),
      }}
    />
  )
}
