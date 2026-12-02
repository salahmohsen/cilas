import { describe, expect, it } from 'vitest'

import InboxNextRoute from '@/app/(frontend)/[locale]/(portal)/tower/inbox-next/page'
import ReviewItemRoute from '@/app/(frontend)/[locale]/(portal)/tower/review/[collection]/[id]/page'
import ReviewRoute from '@/app/(frontend)/[locale]/(portal)/tower/review/page'

import { navigationOutcome } from '../../../testing/redirect.test-utils'

const redirectOf = (page: () => Promise<unknown>) => navigationOutcome(page)

describe('the old addresses of the Inbox', () => {
  it.each(['en', 'ar'])('To review goes to the Inbox in %s', async (locale) => {
    expect(await redirectOf(() => ReviewRoute({ params: Promise.resolve({ locale }) }))).toEqual({
      redirect: `/${locale}/tower/inbox`,
    })
  })

  it.each(['articles', 'courses', 'publications'])(
    'a To review pane of %s keeps its item',
    async (collection) => {
      const params = Promise.resolve({ locale: 'ar', collection, id: '12' })
      expect(await redirectOf(() => ReviewItemRoute({ params }))).toEqual({
        redirect: `/ar/tower/inbox?item=${collection}:12`,
      })
    },
  )

  it('a pane address that names no item opens the plain Inbox', async () => {
    const params = Promise.resolve({ locale: 'en', collection: 'users', id: '1' })
    expect(await redirectOf(() => ReviewItemRoute({ params }))).toEqual({
      redirect: '/en/tower/inbox',
    })
  })

  it.each([
    [{ item: 'courses:3' }, '/en/tower/inbox?item=courses:3'],
    [{}, '/en/tower/inbox'],
    [{ item: 'junk' }, '/en/tower/inbox'],
  ])('the preview address with %j goes to %s', async (query, target) => {
    const props = {
      params: Promise.resolve({ locale: 'en' }),
      searchParams: Promise.resolve(query),
    }
    expect(await redirectOf(() => InboxNextRoute(props))).toEqual({ redirect: target })
  })
})
