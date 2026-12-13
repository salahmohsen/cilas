'use client'

import { useLocale, useTranslations } from 'next-intl'

import {
  type Announcement,
  AnnouncementBar,
} from '@/components/arc/announcement-bar/announcement-bar'
import { DeadlineCountdown } from '@/components/home/deadline-countdown'

export type Deadline = { id: string; title: string; href: string; deadline: string }
/** An announcement an admin writes in Site settings. `href` already carries the language. */
export type Notice = { id: string; message: string; link?: { href: string; label?: string } }

/**
 * A bar over every page, above the site header: the admins' announcements,
 * then each open registration with a deadline, what closes and when. Several
 * take turns; dismissing hides the bar until the set of messages changes.
 */
export function SiteAnnouncementBar({
  notices,
  deadlines,
}: {
  notices: Notice[]
  deadlines: Deadline[]
}) {
  const t = useTranslations('Home')
  const tc = useTranslations('Home.controls')
  const locale = useLocale()
  const messages: Announcement[] = [
    ...notices.map((n) => ({
      id: n.id,
      message: <span dir="auto">{n.message}</span>,
      action: n.link && { label: n.link.label ?? t('details'), href: n.link.href },
    })),
    ...deadlines.map((item) => ({
      id: item.id,
      // The words and the time left are one group; the action sits further off.
      message: (
        <span className="deadline-message">
          <span>
            <span dir="auto">{item.title}</span> {t('announcementClosesIn')}
          </span>
          <DeadlineCountdown deadline={item.deadline} />
        </span>
      ),
      action: { label: t('details'), href: `/${locale}${item.href}` },
    })),
  ]
  if (!messages.length) return null
  return (
    <AnnouncementBar
      controls={messages.length > 1}
      // A new set of messages brings the bar back. A notice's id is its Payload row
      // id, which stays the same when its text is edited, so the text joins the key.
      id={`home-deadlines-${[
        ...notices.map((n) => `${n.id}:${hash(n.message + (n.link?.href ?? ''))}`),
        ...deadlines.map((d) => d.id),
      ].join('-')}`}
      label={t('announcement')}
      labels={{
        previous: tc('previous'),
        next: tc('next'),
        pause: tc('pause'),
        resume: tc('resume'),
        dismiss: tc('dismiss'),
        position: (position, total) => tc('position', { position, total }),
      }}
      messages={messages}
      tone="inverted"
    />
  )
}

// A short stable fingerprint for the dismissal key (djb2).
const hash = (text: string) => {
  let h = 5381
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}
