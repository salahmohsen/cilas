import { getBridgeYear } from '@/api/programmes.api'
import { localeOf } from '@/i18n/routing'
import { BRIDGE_PATH } from '@/lib/paths'
import config from '@payload-config'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'

import { bridgePageMetadata } from './page-metadata'

/** The Bridge page's metadata: the current year's. Shared with its share card. */
export async function bridgeMetadata(locale: string): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: 'Bridge' })
  const year = await getBridgeYear(await getPayload({ config }), localeOf(locale))
  return bridgePageMetadata(year, {
    path: BRIDGE_PATH,
    locale,
    title: t('metaTitle'),
    description: t('metaDescription'),
  })
}
