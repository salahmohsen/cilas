import type { Payload } from 'payload'
import { describe, expect, it } from 'vitest'

import { getArticleForReading } from '@/api/articles.api'
import type { Locale } from '@/i18n/routing'
import type { Article } from '@/payload-types'

const text = (value: string) => ({
  type: 'paragraph',
  version: 1,
  children: [{ type: 'text', version: 1, text: value, format: 0, mode: 'normal' }],
})
const root = (...children: object[]) =>
  ({
    root: { type: 'root', version: 1, direction: null, format: '', indent: 0, children },
  }) as Article['body']
const emptyParagraph = { type: 'paragraph', version: 1, children: [] }

const article = (title: string, body: Article['body']) => ({ id: 1, title, body }) as Article

const payloadWith = (byLocale: Record<Locale, Article>) =>
  ({
    find: async ({ locale }: { locale: Locale }) => ({ docs: [byLocale[locale]] }),
  }) as unknown as Payload

const read = (en: Article, ar: Article, locale: Locale) =>
  getArticleForReading(payloadWith({ en, ar }), 'a-slug', { locale })

describe('an article read in the site language', () => {
  it('shows the English text when the article has English text', async () => {
    const reading = await read(
      article('A title', root(text('English text'))),
      article('عنوان', root(text('نص عربي'))),
      'en',
    )
    expect(reading?.contentLocale).toBe('en')
    expect(reading?.body).toEqual(root(text('English text')))
    expect(reading?.hasOther).toBe(true)
  })

  it('shows the Arabic text, read right to left, when the English body is missing', async () => {
    const reading = await read(article('', null), article('عنوان', root(text('نص عربي'))), 'en')
    expect(reading?.contentLocale).toBe('ar')
    expect(reading?.body).toEqual(root(text('نص عربي')))
    expect(reading?.title).toBe('عنوان')
  })

  it('shows the Arabic text when the English editor was cleared to an empty paragraph', async () => {
    const reading = await read(
      article('', root(emptyParagraph)),
      article('عنوان', root(text('نص عربي'))),
      'en',
    )
    expect(reading?.contentLocale).toBe('ar')
    expect(reading?.body).toEqual(root(text('نص عربي')))
  })

  it('shows the English text on the Arabic page when only English has text', async () => {
    const reading = await read(
      article('A title', root(text('English text'))),
      article('', root(emptyParagraph)),
      'ar',
    )
    expect(reading?.contentLocale).toBe('en')
  })
})
