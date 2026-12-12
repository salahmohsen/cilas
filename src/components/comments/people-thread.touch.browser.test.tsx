import { cleanup, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'

import '@/components/arc/foundation.css'
import '@/app/(frontend)/skin.css'
import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'
import type { Locale } from '@/i18n/routing'

import { IntlProvider, messagesOf } from '../../../testing/intl.test-utils'
import { expectPlaceholderFits } from '../../../testing/placeholder.test-utils'
import { PeopleThread } from './people-thread'

afterEach(() => {
  cleanup()
  document.documentElement.removeAttribute('dir')
})

const me = { id: '1', name: 'Mona Member' }

const thread = (locale: Locale) => {
  const words = messagesOf[locale].SpaceThread
  return (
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
  )
}

const monaCard = {
  id: 1,
  name: me.name,
  photo: null,
  role: 'Fellow',
  bio: null,
  links: [],
  href: null,
}

const tappableAcross = (element: Element) => {
  const { left, width, top, height } = element.getBoundingClientRect()
  const x = left + width / 2
  const middle = top + height / 2
  return [-21, 0, 21].map((offset) =>
    element.contains(document.elementFromPoint(x, middle + offset)),
  )
}

describe.each(['en', 'ar'] as const)(
  'names in the comment thread on a touch phone (%s)',
  (locale) => {
    const words = messagesOf[locale].CommentThread
    const show = (cards: ReadonlyMap<string, typeof monaCard>) => {
      document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr'
      render(
        <IntlProvider locale={locale}>
          <div style={{ paddingBlock: 80 }}>
            <PeopleThread
              cards={cards}
              showHeader={false}
              currentUser={me}
              people={[me]}
              defaultComments={[
                {
                  id: '9',
                  author: me,
                  body: `First line of the comment\nthen a second line\nthen @${me.name} here\nand a last line`,
                  mentions: [me],
                  createdAt: '1h',
                },
              ]}
              labels={{
                thread: 'Thread',
                commentCount: (count) => String(count),
                empty: 'Empty',
                deletedText: 'Deleted',
                deletedComment: 'Deleted',
                showReplies: (count) => String(count),
              }}
            />
          </div>
        </IntlProvider>,
      )
    }

    it('gives the author name and a mention a 44px hit area, and leaves Reply its own', async () => {
      show(new Map([['1', monaCard]]))
      const author = await screen.findByRole('button', { name: me.name })
      const mention = screen.getByRole('button', { name: `@${me.name}` })
      await expect.poll(() => tappableAcross(author)).toEqual([true, true, true])
      await expect.poll(() => tappableAcross(mention)).toEqual([true, true, true])
      const reply = screen.getByRole('button', { name: words.reply })
      const { left, width, top, height } = reply.getBoundingClientRect()
      expect(reply.contains(document.elementFromPoint(left + width / 2, top + height / 2))).toBe(
        true,
      )
    })

    it('leaves a name with no card as plain text', async () => {
      show(new Map())
      await screen.findByRole('button', { name: words.reply })
      expect(screen.queryByRole('button', { name: me.name })).toBeNull()
      expect(screen.queryByRole('button', { name: `@${me.name}` })).toBeNull()
    })
  },
)

const places: Record<string, (children: ReactNode) => ReactNode> = {
  space: (children) => children,
  'applicant sheet': (children) => (
    <BottomSheet open onOpenChange={() => {}} title="Applicant">
      {children}
    </BottomSheet>
  ),
}

describe.each(Object.keys(places))('the comment thread on a touch phone, in the %s', (place) => {
  it.each([
    [360, 'en'],
    [360, 'ar'],
    [390, 'en'],
    [390, 'ar'],
  ] as const)(
    'shows each placeholder in full at %ipx in %s: new comment, reply and edit',
    async (width, locale) => {
      expect(matchMedia('(pointer: coarse)').matches).toBe(true)
      await page.viewport(width, 844)
      document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr'
      render(<IntlProvider locale={locale}>{places[place]!(thread(locale))}</IntlProvider>)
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
