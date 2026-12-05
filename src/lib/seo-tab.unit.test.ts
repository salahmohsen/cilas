import type { Config, Field } from 'payload'
import { describe, expect, it } from 'vitest'

import { SEO_COLLECTIONS } from '@/lib/seo'
import { seoTabFor, withSeoTab } from '@/lib/seo-tab'
import config from '@/payload.config'

const meta: Field = {
  name: 'meta',
  type: 'group',
  label: 'SEO',
  fields: [{ name: 'title', type: 'text' }],
}
const tabs: Field = {
  type: 'tabs',
  tabs: [{ label: 'Overview', fields: [{ name: 'subtitle', type: 'text' }] }],
}
const courses = (fields: Field[]) => ({ slug: 'courses', fields })

describe('withSeoTab', () => {
  it('moves the meta group into a last tab named SEO, keeping the field name', () => {
    const out = withSeoTab(courses([{ name: 'title', type: 'text' }, tabs, meta]))
    expect(out.fields.map((f) => f.type)).toEqual(['text', 'tabs'])
    const inner = out.fields.find((f) => f.type === 'tabs')
    const seo = inner && 'tabs' in inner ? inner.tabs.at(-1) : undefined
    expect(seo?.label).toMatchObject({ en: 'SEO' })
    expect(seo?.fields).toHaveLength(1)
    expect(seo?.fields[0]).toMatchObject({ name: 'meta', type: 'group', label: false })
    expect(inner && 'tabs' in inner ? inner.tabs[0]?.label : null).toBe('Overview')
  })

  it('fails loudly when the collection has no tabs or no meta group', () => {
    expect(() => withSeoTab(courses([meta]))).toThrow('courses')
    expect(() => withSeoTab(courses([tabs]))).toThrow('courses')
  })
})

describe('seoTabFor', () => {
  it('changes only the named collections', async () => {
    const config = {
      collections: [courses([tabs, meta]), { slug: 'articles', fields: [meta] }],
    } as unknown as Config
    const out = await seoTabFor(['courses'])(config)
    expect(out.collections?.[1]?.fields).toEqual([meta])
    expect(out.collections?.[0]?.fields.map((f) => f.type)).toEqual(['tabs'])
  })
})

const hasMeta: (fields: Field[]) => boolean = (fields) =>
  fields.some((field) => {
    if ('name' in field && field.name === 'meta') return true
    if (field.type === 'tabs') return field.tabs.some((tab) => hasMeta(tab.fields))
    return 'fields' in field && hasMeta(field.fields)
  })

describe('the built config', () => {
  it('shows every SEO section in a tab of its own', async () => {
    const { collections, globals } = await config
    const withSeo = [...collections, ...globals].filter(({ fields }) => hasMeta(fields))
    expect(withSeo.map(({ slug }) => slug).sort()).toEqual([...SEO_COLLECTIONS].sort())

    for (const { slug, fields } of withSeo) {
      const tabs = fields.flatMap((field) => (field.type === 'tabs' ? field.tabs : []))
      const seo = tabs.at(-1)
      expect(seo?.label, slug).toEqual({ en: 'SEO', ar: 'تحسين محركات البحث' })
      expect(seo?.fields, slug).toMatchObject([{ type: 'group', name: 'meta' }])
      const rest = fields.map((field) =>
        field.type === 'tabs' ? { ...field, tabs: field.tabs.slice(0, -1) } : field,
      )
      expect(hasMeta(rest), slug).toBe(false)
    }
  })
})
