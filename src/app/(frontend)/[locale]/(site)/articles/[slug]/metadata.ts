import { getArticleForReading } from '@/api/articles.api'
import type { Reader } from '@/lib/reader'
import type { Locale } from '@/i18n/routing'
import { excerptOf } from '@/lib/articles'
import { detailPath } from '@/lib/paths'
import { buildPageMetadata, seoValues } from '@/lib/seo'
import config from '@payload-config'
import type { Metadata } from 'next'
import { getPayload } from 'payload'
type View = { locale: string; slug: string; user: Reader }
/** The page metadata. Shared by the cached page and the signed-in one. */
export async function articleMetadata({ locale, slug, user }: View): Promise<Metadata> {
  const payload = await getPayload({ config })
  const reading = await getArticleForReading(payload, slug, { locale: locale as Locale, user })
  if (!reading) return {}
  const { article, title, subtitle, body } = reading
  return buildPageMetadata({
    ...seoValues(article.meta, {
      title: `${title} — CILAS`,
      description: excerptOf({ subtitle, body }, 160),
      image: article.cover_image,
    }),
    path: detailPath('articles', String(article.slug)),
    locale,
    type: 'article',
  })
}
