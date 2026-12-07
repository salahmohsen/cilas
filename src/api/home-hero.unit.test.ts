import type { Payload } from 'payload'
import { expect, it } from 'vitest'

import { getHomeHero } from '@/api/home.api'

const settings = (description: unknown) =>
  ({ findGlobal: async () => ({ hero: { description } }) }) as unknown as Payload

const paragraphs = (...texts: string[]) => ({
  root: {
    type: 'root',
    version: 1,
    children: texts.map((text) => ({
      type: 'paragraph',
      version: 1,
      children: text ? [{ type: 'text', text, version: 1 }] : [],
    })),
  },
})

it('gives the description editors wrote', async () => {
  const description = paragraphs('Knowledge is made together.')
  expect((await getHomeHero(settings(description), 'en')).description).toEqual(description)
})

it('treats an unset or wordless description as none, so the default text shows', async () => {
  for (const description of [null, undefined, paragraphs(''), paragraphs('  ', '')]) {
    expect((await getHomeHero(settings(description), 'ar')).description).toBeNull()
  }
})
