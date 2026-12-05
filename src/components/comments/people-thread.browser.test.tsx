import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, onTestFinished } from 'vitest'
import { page, userEvent } from 'vitest/browser'

import '@/components/arc/foundation.css'
import type { Locale } from '@/i18n/routing'

import { IntlProvider, messagesOf } from '../../../testing/intl.test-utils'
import { asTouchScreen, expectPlaceholderFits } from '../../../testing/placeholder.test-utils'
import { PeopleThread } from './people-thread'

afterEach(() => {
  cleanup()
  document.documentElement.removeAttribute('dir')
})

const me = { id: '1', name: 'Mona Member' }

const thread = (locale: Locale) => {
  const words = messagesOf[locale].SpaceThread
  return (
    <IntlProvider locale={locale}>
      <PeopleThread
        cards={new Map()}
        currentUser={me}
        people={[me]}
        defaultComments={[{ id: '9', author: me, body: 'Saved', createdAt: '1h' }]}
        labels={{
          thread: words.thread,
          commentCount: (count) => String(count),
          empty: words.empty,
          deletedText: words.deletedText,
          deletedComment: words.deletedComment,
          showReplies: (count) => String(count),
        }}
      />
    </IntlProvider>
  )
}

describe('the shared comment thread on a phone', () => {
  it.each([
    [360, 'en'],
    [360, 'ar'],
    [390, 'en'],
    [390, 'ar'],
  ] as const)(
    'shows each placeholder in full at %ipx in %s: new comment, reply and edit',
    async (width, locale) => {
      onTestFinished(await asTouchScreen())
      await page.viewport(width, 844)
      document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr'
      render(thread(locale))
      const words = messagesOf[locale].CommentThread
      expectPlaceholderFits(
        (await screen.findByPlaceholderText(words.placeholder)) as HTMLTextAreaElement,
      )
      await userEvent.click(screen.getByRole('button', { name: words.reply }))
      await screen.findByRole('button', { name: words.cancelReply })
      for (const field of screen.getAllByPlaceholderText(words.placeholder))
        expectPlaceholderFits(field as HTMLTextAreaElement)
      await userEvent.click(screen.getByRole('button', { name: words.edit }))
      expectPlaceholderFits(
        (await screen.findByPlaceholderText(words.editComment)) as HTMLTextAreaElement,
      )
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width)
    },
  )
})
