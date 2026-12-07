import { describe, expect, it } from 'vitest'

import { toArticleCard } from '@/lib/article-cards'
import type { Article } from '@/payload-types'

const options = (locale: string) => ({
  locale,
  format: { dateTime: () => '2026' } as never,
  minutesLabel: (m: number) => `${m} min`,
  and: 'and',
  otherCategory: 'Notes',
})

const article = {
  id: 1,
  slug: 'on-learning',
  title: 'On learning',
  createdAt: '2026-01-02T00:00:00.000Z',
} as Article

describe('toArticleCard', () => {
  it.each(['en', 'ar'])('prefixes the %s locale to the href exactly once', (locale) => {
    expect(toArticleCard(article, options(locale)).href).toBe(`/${locale}/articles/on-learning`)
  })

  it('links to "#" when the article has no slug', () => {
    expect(toArticleCard({ ...article, slug: '' }, options('en')).href).toBe('#')
  })
})
