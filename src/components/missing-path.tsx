'use client'

import { useTranslations } from 'next-intl'
import { usePathname } from 'next/navigation'

/** "Nothing lives at /the/path." on the 404: the address as asked for, in a mono chip. */
export function MissingPath() {
  const t = useTranslations('NotFound')
  const path = usePathname()
  if (!path) return null
  return t.rich('missing', {
    path,
    chip: (chunks) => (
      <code className="pub-path-chip" dir="ltr">
        {chunks}
      </code>
    ),
  })
}
