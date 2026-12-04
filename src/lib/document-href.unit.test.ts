import { describe, expect, it } from 'vitest'

import { clientEnv } from '@/env.client'

import {
  adminCreateHref,
  applicantsHref,
  absoluteLink,
  documentHref,
  documentLinks,
  localizedLink,
  resolveNotificationLink,
} from './document-href'
import { NOTIFICATION_KIND_NAMES, REVIEW_KINDS } from './notification-kinds'

const collections = ['articles', 'courses', 'publications'] as const
const viewers = ['owner', 'admin'] as const
const waiting = [true, false] as const

const rows = [...collections, 'users' as const].flatMap((collection) =>
  viewers.flatMap((viewer) => waiting.map((wait) => [collection, viewer, wait] as const)),
)

describe('documentHref', () => {
  const expected = (collection: string, viewer: string, wait: boolean) => {
    if (viewer === 'owner' && (collection === 'articles' || collection === 'courses'))
      return `/tower/${collection}/42`
    if (viewer === 'admin' && wait && collection !== 'users')
      return `/tower/inbox?item=${collection}:42`
    return `/admin/collections/${collection}/42`
  }

  it.each(rows)('gives the right URL for %s, %s, waiting %s', (collection, viewer, wait) => {
    expect(documentHref({ collection, id: 42, viewer, waiting: wait })).toBe(
      expected(collection, viewer, wait),
    )
  })

  it.each(collections)('sends a waiting admin to the Inbox item for %s', (collection) => {
    expect(documentHref({ collection, id: 5, viewer: 'admin', waiting: true })).toBe(
      `/tower/inbox?item=${collection}:5`,
    )
  })

  it.each(collections)(
    'keeps the admin editor for an admin when %s waits on no one',
    (collection) => {
      expect(documentHref({ collection, id: 5, viewer: 'admin', waiting: false })).toBe(
        `/admin/collections/${collection}/5`,
      )
    },
  )

  it('keeps the admin editor for a users link', () => {
    expect(documentHref({ collection: 'users', id: 5, viewer: 'admin', waiting: true })).toBe(
      '/admin/collections/users/5',
    )
  })

  it.each(['articles', 'courses'] as const)(
    'sends an owner of %s to the portal page',
    (collection) => {
      expect(documentHref({ collection, id: 7, viewer: 'owner', waiting: false })).toBe(
        `/tower/${collection}/7`,
      )
    },
  )

  it('keeps a publication owner on the admin editor', () => {
    expect(
      documentHref({ collection: 'publications', id: 7, viewer: 'owner', waiting: false }),
    ).toBe('/admin/collections/publications/7')
  })
})

describe('documentLinks', () => {
  it.each(collections)(
    'holds the Inbox item, the old To review page and the old root of a %s',
    (collection) => {
      expect(documentLinks(collection, 42)).toEqual(
        expect.arrayContaining([
          `/tower/inbox?item=${collection}:42`,
          `/tower/review/${collection}/42`,
          `/spaces/review/${collection}/42`,
          `/admin/collections/${collection}/42`,
        ]),
      )
    },
  )
})

describe('resolveNotificationLink', () => {
  const review = [
    'submitted',
    'approved',
    'changes_requested',
    'rejected',
    'removed',
    'withdrawn',
    'review_assigned',
    'initially_approved',
  ]
  const other = [
    'application',
    'joined',
    'mention',
    'comment',
    'reply',
    'reaction',
    'announcement',
    'event_changed',
    'moderation',
    'report',
  ]
  const stored = (collection: string) => [
    `/tower/inbox?item=${collection}:5`,
    `/spaces/inbox?item=${collection}:5`,
    `/admin/collections/${collection}/5`,
    `/tower/${collection}/5`,
    `/tower/review/${collection}/5`,
    `/spaces/${collection}/5`,
    `/spaces/review/${collection}/5`,
    new URL(`/admin/collections/${collection}/5`, clientEnv.NEXT_PUBLIC_SERVER_URL).href,
  ]

  it('splits every kind into review and other', () => {
    expect([...review, ...other].toSorted()).toEqual([...NOTIFICATION_KIND_NAMES].toSorted())
    expect([...REVIEW_KINDS].toSorted()).toEqual(review.toSorted())
  })

  it.each(review.flatMap((kind) => collections.map((collection) => [kind, collection] as const)))(
    'opens the Inbox thread for %s of %s, from every stored link',
    (kind, collection) => {
      for (const link of stored(collection))
        for (const locale of ['en', 'ar'] as const)
          expect(resolveNotificationLink({ kind, link }, locale)).toBe(
            `/${locale}/tower/inbox?item=${collection}:5`,
          )
    },
  )

  it.each(other)('keeps the page a %s notification names', (kind) => {
    const resolve = (link: string) => resolveNotificationLink({ kind, link }, 'ar')
    expect(resolve('/admin/collections/articles/5')).toBe('/admin/collections/articles/5')
    expect(resolve('/tower/articles/5')).toBe('/ar/tower/articles/5')
    expect(resolve('/spaces/community/posts/2?c=1#x')).toBe('/ar/tower/community/posts/2?c=1#x')
    expect(resolve('/en/tower/course/a')).toBe('/en/tower/course/a')
  })

  it('keeps a review link that names no reviewed document', () => {
    const resolve = (link: string) => resolveNotificationLink({ kind: 'approved', link }, 'en')
    expect(resolve('/admin/collections/users/3')).toBe('/admin/collections/users/3')
    expect(resolve('/admin/collections/articles/5/versions/3')).toBe(
      '/admin/collections/articles/5/versions/3',
    )
    expect(resolve('/blog/articles/5')).toBe('/blog/articles/5')
  })

  it.each([
    null,
    undefined,
    '',
    'https://evil.test/tower/articles/5',
    '//evil.test/tower/articles/5',
    '/\\evil.test',
    'javascript:alert(1)',
  ])('opens nothing for %s', (link) => {
    expect(resolveNotificationLink({ kind: 'approved', link }, 'en')).toBeNull()
  })
})

describe('adminCreateHref', () => {
  it.each(collections)('gives the create page for %s', (collection) => {
    expect(adminCreateHref(collection)).toBe(`/admin/collections/${collection}/create`)
  })
})

describe('applicantsHref', () => {
  it('opens a course application on the portal page', () => {
    expect(applicantsHref({ application: 4, programme: false })).toBe(
      '/tower/applicants?application=4',
    )
  })

  it('opens a programme application on the admin page', () => {
    expect(applicantsHref({ application: 4, programme: true })).toBe(
      '/admin/applicants?application=4',
    )
  })

  it('opens applicants for a course', () => {
    expect(applicantsHref({ course: 3 })).toBe('/tower/applicants?course=3')
  })

  it.each(['en', 'ar'] as const)('a stored applicants link opens in %s', (locale) => {
    const resolve = (link: string) => resolveNotificationLink({ kind: 'application', link }, locale)
    for (const target of [{ application: 4, programme: false }, { course: 3 }])
      expect(resolve(applicantsHref(target))).toBe(`/${locale}${applicantsHref(target)}`)
    expect(resolve('/admin/applicants?application=4')).toBe('/admin/applicants?application=4')
  })
})

describe('localizedLink', () => {
  it.each(['en', 'ar'] as const)('prefixes a Spaces path with %s', (locale) => {
    expect(localizedLink('/tower/inbox?item=articles:5', locale)).toBe(
      `/${locale}/tower/inbox?item=articles:5`,
    )
  })

  it('keeps other paths and already localized links', () => {
    expect(localizedLink('/admin/collections/users/3', 'ar')).toBe('/admin/collections/users/3')
    expect(localizedLink('/spaceship', 'ar')).toBe('/spaceship')
    expect(localizedLink('/en/tower/groups/3', 'ar')).toBe('/en/tower/groups/3')
  })
})

describe('absoluteLink', () => {
  it('adds the site URL and joins the path with one slash', () => {
    expect(absoluteLink('/tower?view=admin', 'ar')).toBe(
      new URL('/ar/tower?view=admin', clientEnv.NEXT_PUBLIC_SERVER_URL).href,
    )
    expect(absoluteLink('/admin/collections/users/3', 'ar')).toBe(
      new URL('/admin/collections/users/3', clientEnv.NEXT_PUBLIC_SERVER_URL).href,
    )
  })
})

// @ts-expect-error A fellow is not a document viewer.
const invalidViewer: Parameters<typeof documentHref>[0]['viewer'] = 'fellow'
void invalidViewer
