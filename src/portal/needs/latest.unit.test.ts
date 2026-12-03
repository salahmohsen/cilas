import type { Payload } from 'payload'
import { describe, expect, it } from 'vitest'

import type { User } from '@/payload-types'

import { latestRows } from './latest'

describe('latestRows', () => {
  const links = [
    '/tower/course/study/posts/4',
    '/en/tower/community/3',
    '/ar/tower/cohort/spring',
    '/tower/community',
    'https://cilas.example/tower/course/study?session=a',
    '/admin/collections/articles/1',
    '/en/tower/courses',
    '/en/tower/inbox',
    '/en/study',
    null,
  ]
  const linksWith = async (mode: 'on' | 'trial' | 'off') => {
    const payload = {
      findGlobal: async () => ({ spaces_mode: mode }),
      find: async () => ({ docs: links.map((link, id) => ({ id, link })), hasNextPage: false }),
    } as unknown as Payload
    const { rows } = await latestRows(payload, { id: 1 } as User, 30)
    return rows.map((row) => row.link)
  }

  it('drops the link of a row that opens a space page while spaces are off', async () => {
    expect(await linksWith('off')).toEqual([
      null,
      null,
      null,
      null,
      null,
      '/admin/collections/articles/1',
      '/en/tower/courses',
      '/en/tower/inbox',
      '/en/study',
      null,
    ])
  })

  it.each(['on', 'trial'] as const)('keeps every link while spaces are %s', async (mode) => {
    expect(await linksWith(mode)).toEqual(links)
  })
})
