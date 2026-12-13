import { describe, expect, it } from 'vitest'

import { messagesOf } from '../../../testing/intl.test-utils'
import { portalNav } from './portal-nav'

const lookup = (messages: object, key: string) =>
  key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], {
    Portal: (messages as { Portal: unknown }).Portal,
  })

describe('portalNav', () => {
  it.each([
    [[], ['home', 'inbox', 'calendar']],
    [['member'], ['home', 'inbox', 'calendar', 'articles']],
    [['non_degree_seeking'], ['home', 'inbox', 'calendar', 'articles']],
    [['fellow'], ['home', 'inbox', 'calendar', 'articles', 'courses', 'applicants']],
    [['admin'], ['home', 'inbox', 'calendar', 'articles', 'courses', 'applicants']],
    [['super_admin'], ['home', 'inbox', 'calendar', 'articles', 'courses', 'applicants']],
  ] as const)('roles %j see %j', (roles, keys) => {
    expect(portalNav({ roles: [...roles] }).map((item) => item.key)).toEqual(keys)
  })

  it.each([[[]], [['member']], [['fellow']], [['admin']]] as const)(
    'Inbox is the second top item and Calendar the third for roles %j',
    (roles) => {
      const items = portalNav({ roles: [...roles] })
      expect(items[1]).toEqual({
        key: 'inbox',
        labelKey: 'nav.inbox',
        group: 'top',
        href: '/tower/inbox',
        icon: 'inbox',
      })
      expect(items[2]).toEqual({
        key: 'calendar',
        labelKey: 'nav.calendar',
        group: 'top',
        href: '/tower/calendar',
        icon: 'calendar',
      })
    },
  )

  it('portalNav takes one argument and no item has a count field', () => {
    expect(portalNav.length).toBe(1)
    for (const item of portalNav({ roles: ['super_admin'] }))
      expect(item).not.toHaveProperty('count')
  })

  it('no account gets a To review item: the Inbox holds the reviews', () => {
    for (const roles of [['admin'], ['super_admin'], ['fellow'], ['member']] as const)
      expect(portalNav({ roles: [...roles] }).map((item) => item.href)).not.toContain(
        '/tower/review',
      )
  })

  it('no account gets /admin in the portal nav: Dashboard lives in the workspace switcher', () => {
    for (const roles of [['admin'], ['super_admin'], ['fellow'], ['member']] as const)
      expect(portalNav({ roles: [...roles] }).map((item) => item.href)).not.toContain('/admin')
  })

  it.each([
    [['member'], { articles: 'myWork' }],
    [['fellow'], { articles: 'myWork', courses: 'myWork' }],
    [['admin'], { articles: 'admin', courses: 'admin' }],
  ] as const)('the list items of %j sit in %j', (roles, groups) => {
    const items = portalNav({ roles: [...roles] }).filter(
      (item) => item.key === 'articles' || item.key === 'courses',
    )
    expect(Object.fromEntries(items.map((item) => [item.key, item.group]))).toEqual(groups)
  })

  it('the list items are portal pages', () => {
    expect(
      portalNav({ roles: ['fellow'] }).filter(
        (item) => item.key === 'articles' || item.key === 'courses',
      ),
    ).toEqual([
      {
        key: 'articles',
        labelKey: 'nav.articles',
        group: 'myWork',
        href: '/tower/articles',
        icon: 'articles',
      },
      {
        key: 'courses',
        labelKey: 'nav.courses',
        group: 'myWork',
        href: '/tower/courses',
        icon: 'courses',
      },
    ])
  })

  it.each([
    ['fellow', 'teaching'],
    ['admin', 'admin'],
  ] as const)('Applicants is a portal page for the %s, in the %s group', (role, group) => {
    expect(portalNav({ roles: [role] }).find((item) => item.key === 'applicants')).toEqual({
      key: 'applicants',
      labelKey: 'nav.applicants',
      group,
      href: '/tower/applicants',
      icon: 'applicants',
    })
  })

  it('every label key exists in both languages', () => {
    const keys = portalNav({ roles: ['super_admin'] }).map((item) => `Portal.${item.labelKey}`)
    for (const messages of Object.values(messagesOf))
      for (const key of keys) expect(typeof lookup(messages, key), key).toBe('string')
  })
})
