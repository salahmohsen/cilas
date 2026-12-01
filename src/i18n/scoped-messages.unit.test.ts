import type { AbstractIntlMessages } from 'next-intl'
import { describe, expect, it } from 'vitest'

import ar from '../../messages/ar.json'
import en from '../../messages/en.json'
import { INBOX_MESSAGES, rootMessages, scopedMessages } from './scoped-messages'

describe.each([
  ['en', en],
  ['ar', ar],
])('the scoped messages in %s', (_locale, json) => {
  const messages = json as unknown as AbstractIntlMessages & { Portal: Record<string, unknown> }

  it('keep the words of the Inbox out of the root provider and leave every other word in', () => {
    const root = rootMessages(messages) as { Portal: Record<string, unknown> }
    expect(root.Portal).not.toHaveProperty('oneInbox')
    expect(Object.keys(root.Portal)).toEqual(
      Object.keys(messages.Portal).filter((name) => name !== 'oneInbox'),
    )
    expect(Object.keys(rootMessages(messages))).toEqual(Object.keys(messages))
  })

  it('give the Inbox page its own words, and nothing else', () => {
    const own = scopedMessages(messages, INBOX_MESSAGES)
    expect(Object.keys(own)).toEqual(['Portal'])
    expect(Object.keys(own.Portal as object)).toEqual(['oneInbox'])
    expect(own.Portal).toEqual({ oneInbox: messages.Portal.oneInbox })
  })
})
