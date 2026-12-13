import config from '@payload-config'
import { getPayload } from 'payload'

import { getOpenNow } from '@/api/home.api'
import { type Notice, SiteAnnouncementBar } from '@/components/site-announcement-bar'

type Locale = 'en' | 'ar'

// A site path is stored without its language, so one link serves both.
const resolveLink = (link: string, locale: Locale) =>
  link.startsWith('/') ? `/${locale}${link}` : link

async function getNotices(locale: Locale): Promise<Notice[]> {
  const payload = await getPayload({ config })
  const settings = await payload
    .findGlobal({ slug: 'site-settings', locale, depth: 0, select: { announcements: true } })
    .catch(() => null)
  return (settings?.announcements ?? []).flatMap((a) =>
    a.message && a.id
      ? [
          {
            id: a.id,
            message: a.message,
            link: a.link
              ? { href: resolveLink(a.link, locale), label: a.link_label || undefined }
              : undefined,
          },
        ]
      : [],
  )
}

export async function SiteAnnouncements({ locale }: { locale: Locale }) {
  const payload = await getPayload({ config })
  const [notices, open] = await Promise.all([getNotices(locale), getOpenNow(payload, locale)])
  return (
    <SiteAnnouncementBar
      notices={notices}
      deadlines={open.flatMap((item) =>
        item.deadline
          ? [{ id: item.href, title: item.title, href: item.href, deadline: item.deadline }]
          : [],
      )}
    />
  )
}
