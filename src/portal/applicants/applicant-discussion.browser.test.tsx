import { render, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'

import '@/components/arc/foundation.css'

import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'
import { Drawer, DrawerContent } from '@/components/arc/drawer/drawer'
import type { Locale } from '@/i18n/routing'

import type { AbstractIntlMessages } from 'next-intl'

import { applicantsPageMessages } from '@/i18n/scoped-messages'

import { IntlProvider, messagesOf } from '../../../testing/intl.test-utils'
import { mockNetwork } from '../../../testing/msw-browser.test-utils'
import { removed } from '../../../testing/removed.test-utils'
import { ApplicantDiscussion } from './applicant-discussion'
import type { Discussion, DiscussionComment } from './discussion'

const ADMIN = 1
const FELLOW = 2

let comments: DiscussionComment[] = []
let sent: { method: string; path: string; body: unknown }[] = []
let refuse = false
let unreadable = false
let held = new Map<string, Promise<void>>()
let namesakes = false
let asked: (string | null)[] = []

const comment = (id: number, author: number, body: string) =>
  ({
    id,
    parent: null,
    author,
    body,
    mentions: [],
    createdAt: new Date().toISOString(),
    edited: false,
    deleted: false,
    reactions: { counts: {}, mine: [] },
  }) satisfies DiscussionComment

const person = (id: number, name: string, role: 'team' | 'fellow') => ({
  id,
  profile: { id: id + 10, name, photo: null, bio: null, links: [], href: null },
  role,
  fallbackSeed: `seed-${id}`,
  mentionable: true,
})

const thread = () =>
  ({
    me: ADMIN,
    people: [
      person(ADMIN, 'Mona Admin', 'team'),
      person(FELLOW, 'Farid Fellow', 'fellow'),
      ...(namesakes ? [person(3, 'Farid Fellow', 'fellow')] : []),
    ],
    comments,
  }) satisfies Discussion

mockNetwork(
  http.post('/api/applicant-comment-reactions/toggle', async ({ request }) => {
    const body = (await request.json()) as { comment: number; reaction: 'agree'; on: boolean }
    sent.push({ method: 'POST', path: new URL(request.url).pathname, body })
    comments = comments.map((one) =>
      one.id === body.comment
        ? { ...one, reactions: { counts: { agree: 1 }, mine: ['agree'] } }
        : one,
    )
    return HttpResponse.json(body)
  }),
  http.get('/api/applicant-comments/thread', ({ request }) => {
    asked.push(new URL(request.url).searchParams.get('choice'))
    return unreadable ? new HttpResponse(null, { status: 500 }) : HttpResponse.json(thread())
  }),
  http.patch('/api/applicant-comments/:id', async ({ request }) => {
    const body = (await request.json()) as { body: string }
    sent.push({ method: 'PATCH', path: new URL(request.url).pathname, body })
    await held.get(body.body)
    return new HttpResponse(null, { status: 403 })
  }),
  http.post('/api/applicant-comments/:id/remove', ({ request }) => {
    sent.push({ method: 'POST', path: new URL(request.url).pathname, body: null })
    comments = []
    return HttpResponse.json({ id: 1 })
  }),
  http.post('/api/applicant-comments', async ({ request }) => {
    const body = (await request.json()) as { body: string; mentions: number[] }
    sent.push({ method: 'POST', path: new URL(request.url).pathname, body })
    if (refuse) return new HttpResponse(null, { status: 403 })
    await held.get(body.body)
    const id = 20 + comments.length
    comments = [...comments, { ...comment(id, ADMIN, body.body), mentions: body.mentions }]
    return HttpResponse.json({ doc: { id } }, { status: 201 })
  }),
)

afterEach(() => {
  comments = []
  sent = []
  refuse = false
  unreadable = false
  held = new Map()
  namesakes = false
  asked = []
  document.documentElement.removeAttribute('dir')
})

const setup = async (locale: Locale = 'en') => {
  await page.viewport(390, 844)
  document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr'
  render(
    <IntlProvider
      locale={locale}
      messages={applicantsPageMessages(messagesOf[locale] as unknown as AbstractIntlMessages)}
    >
      <ApplicantDiscussion application={101} choice="course:2" />
    </IntlProvider>,
  )
  const words = {
    ...messagesOf[locale].Portal.applicants.comments,
    ...messagesOf[locale].CommentThread,
  }
  return { words, field: await screen.findByPlaceholderText(words.placeholder) }
}

describe('applicant discussion', () => {
  it('writes a comment with a mention by keyboard, and names the card it was written on', async () => {
    const { field } = await setup()
    await userEvent.click(field)
    await userEvent.keyboard('Can you check this, @Far')
    await screen.findByRole('option', { name: /Farid Fellow/ })
    await userEvent.keyboard('{Enter}')
    await userEvent.keyboard('?{Control>}{Enter}{/Control}')
    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]!.body).toEqual({
      application: 101,
      choice: 'course:2',
      parent: null,
      body: 'Can you check this, @Farid Fellow ?',
      mentions: [FELLOW],
    })
    expect(await screen.findByText('@Farid Fellow')).toBeVisible()
    expect(new Set(asked)).toEqual(new Set(['course:2']))
  })

  it('reacts to a comment with the space reactions', async () => {
    comments = [comment(1, FELLOW, 'Strong portfolio')]
    await setup()
    await userEvent.click(
      await screen.findByRole('button', { name: messagesOf.en.CommentThread.addReaction }),
    )
    await userEvent.click(
      await screen.findByRole('button', { name: messagesOf.en.SpaceReactions.agree }),
    )
    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]).toEqual({
      method: 'POST',
      path: '/api/applicant-comment-reactions/toggle',
      body: { comment: 1, reaction: 'agree', on: true },
    })
  })

  it('keeps the first key typed right after a mention picked by mouse', async () => {
    const { field } = await setup()
    await userEvent.click(field)
    await userEvent.keyboard('@Far')
    const option = await screen.findByRole('option', { name: /Farid Fellow/ })
    option.click()
    await Promise.resolve()
    document.execCommand('insertText', false, 'o')
    await new Promise((frame) => requestAnimationFrame(frame))
    await userEvent.keyboard('k')
    await waitFor(() => expect(field).toHaveValue('@Farid Fellow ok'))
  })

  it('offers edit and delete on the reader’s own comment only, and a reaction on each', async () => {
    comments = [comment(1, ADMIN, 'Mine'), comment(2, FELLOW, 'Theirs')]
    const { words } = await setup()
    await screen.findByText('Theirs')
    expect(screen.getAllByRole('button', { name: words.edit })).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: words.delete })).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: words.addReaction })).toHaveLength(2)
  })

  it.each(['en', 'ar'] as const)(
    'shows “Comment deleted” in muted text over its replies, with nothing to do on it (%s)',
    async (locale) => {
      comments = [
        { ...comment(1, ADMIN, ''), author: null, deleted: true },
        { ...comment(2, ADMIN, 'Still answered'), parent: 1 },
      ]
      const { words } = await setup(locale)
      const said = locale === 'en' ? 'Comment deleted' : 'تم حذف التعليق'
      const line = await screen.findByText(said)
      const gone = screen.getByRole('article', { name: said })
      expect(screen.getByText('Still answered')).toBeVisible()
      expect(getComputedStyle(line).color).not.toBe(
        getComputedStyle(screen.getByText('Still answered')).color,
      )
      expect(gone).not.toHaveTextContent(words.unnamed)
      expect(gone).not.toHaveTextContent('Mona Admin')
      expect(
        within(gone)
          .getAllByRole('button')
          .map((button) => button.textContent),
      ).toEqual([words.hideReplies])
      expect(screen.queryByRole('button', { name: words.reply })).toBeNull()
      expect(screen.getAllByRole('button', { name: words.delete })).toHaveLength(1)
    },
  )

  it('asks to remove a comment', async () => {
    comments = [comment(1, ADMIN, 'Mine')]
    const { words } = await setup()
    await userEvent.click(await screen.findByRole('button', { name: words.delete }))
    const prompt = (await screen.findByText(words.deleteConfirm)).parentElement!
    await userEvent.click(within(prompt).getByRole('button', { name: words.delete }))
    await waitFor(() =>
      expect(sent).toMatchObject([{ method: 'POST', path: '/api/applicant-comments/1/remove' }]),
    )
  })

  it('gives focus back to the button that opened the reactions or the delete prompt', async () => {
    comments = [comment(1, ADMIN, 'Mine')]
    const { words } = await setup()
    const addReaction = async () => screen.findByRole('button', { name: words.addReaction })
    const remove = async () => {
      await waitFor(() => expect(screen.queryByText(words.deleteConfirm)).toBeNull())
      return screen.findByRole('button', { name: words.delete })
    }
    ;(await addReaction()).focus()
    await userEvent.keyboard('{Enter}')
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: messagesOf.en.SpaceReactions.agree }),
      ).toHaveFocus(),
    )
    await userEvent.keyboard('{Escape}')
    await waitFor(async () => expect(await addReaction()).toHaveFocus())
    await userEvent.keyboard('{Enter}')
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: messagesOf.en.SpaceReactions.agree }),
      ).toHaveFocus(),
    )
    await userEvent.keyboard('{Enter}')
    await waitFor(async () => expect(await addReaction()).toHaveFocus())
    ;(await remove()).focus()
    await userEvent.keyboard('{Enter}')
    await screen.findByText(words.deleteConfirm)
    await userEvent.keyboard('{Escape}')
    await waitFor(async () => expect(await remove()).toHaveFocus())
    await userEvent.keyboard('{Enter}')
    await userEvent.click(await screen.findByRole('button', { name: words.cancel }))
    await waitFor(async () => expect(await remove()).toHaveFocus())
    expect(sent.filter((write) => write.path.endsWith('/remove'))).toEqual([])
  })

  it('says a comment was not saved, drops it, and keeps its text in the field', async () => {
    refuse = true
    const { words, field } = await setup()
    await userEvent.click(field)
    await userEvent.keyboard('Not for you{Control>}{Enter}{/Control}')
    expect(await screen.findByRole('alert')).toHaveTextContent(words.saveFailed)
    await waitFor(() => expect(field).toHaveValue('Not for you'))
    expect(screen.queryByRole('article', { name: /Mona Admin/ })).toBeNull()
  })

  it('keeps the new text of an edit that did not save in its editor', async () => {
    comments = [comment(1, ADMIN, 'First words')]
    const { words } = await setup()
    await userEvent.click(await screen.findByRole('button', { name: words.edit }))
    const editor = await screen.findByPlaceholderText(words.editComment)
    await userEvent.clear(editor)
    await userEvent.type(editor, 'Second words')
    await userEvent.click(screen.getByRole('button', { name: words.save }))
    expect(await screen.findByRole('alert')).toHaveTextContent(words.saveFailed)
    await waitFor(() =>
      expect(screen.getByPlaceholderText(words.editComment)).toHaveValue('Second words'),
    )
    expect(screen.getByRole('button', { name: words.save })).toBeEnabled()
    expect(sent).toMatchObject([{ method: 'PATCH', body: { body: 'Second words' } }])
  })

  it('sends an unchanged edit again when both the save and the read after it fail', async () => {
    comments = [comment(1, ADMIN, 'First words')]
    const { words } = await setup()
    await userEvent.click(await screen.findByRole('button', { name: words.edit }))
    const editor = await screen.findByPlaceholderText(words.editComment)
    await userEvent.clear(editor)
    await userEvent.type(editor, 'Second words')
    unreadable = true
    await userEvent.click(screen.getByRole('button', { name: words.save }))
    await screen.findByRole('button', { name: words.retry })
    await waitFor(() =>
      expect(screen.getByPlaceholderText(words.editComment)).toHaveValue('Second words'),
    )
    expect(screen.getByRole('button', { name: words.save })).toBeEnabled()
    await userEvent.click(screen.getByRole('button', { name: words.save }))
    await waitFor(() => expect(sent).toHaveLength(2))
  })

  it('keeps the edit open on another comment when an earlier edit fails, then reopens that one', async () => {
    comments = [comment(1, ADMIN, 'First words'), comment(2, ADMIN, 'Other words')]
    let release = () => {}
    held.set(
      'First changed',
      new Promise((done) => {
        release = done
      }),
    )
    const { words } = await setup()
    await userEvent.click((await screen.findAllByRole('button', { name: words.edit }))[0]!)
    const first = await screen.findByPlaceholderText(words.editComment)
    await userEvent.clear(first)
    await userEvent.type(first, 'First changed')
    await userEvent.click(screen.getByRole('button', { name: words.save }))
    await userEvent.click((await screen.findAllByRole('button', { name: words.edit }))[1]!)
    const second = await screen.findByPlaceholderText(words.editComment)
    await userEvent.clear(second)
    await userEvent.type(second, 'Second draft')
    release()
    expect(await screen.findByRole('alert')).toHaveTextContent(words.saveFailed)
    await new Promise((frame) => requestAnimationFrame(frame))
    expect(screen.getByPlaceholderText(words.editComment)).toHaveValue('Second draft')
    await userEvent.click(screen.getByRole('button', { name: words.cancel }))
    await waitFor(() =>
      expect(screen.getByPlaceholderText(words.editComment)).toHaveValue('First changed'),
    )
  })

  it('keeps two failed edits while a third editor is open, and reopens each in turn', async () => {
    comments = [comment(1, ADMIN, 'One'), comment(2, ADMIN, 'Two'), comment(3, ADMIN, 'Three')]
    const release: Record<string, () => void> = {}
    for (const text of ['One changed', 'Two changed'])
      held.set(text, new Promise((done) => (release[text] = done)))
    const { words } = await setup()
    const change = async (index: number, text: string, save = true) => {
      await userEvent.click((await screen.findAllByRole('button', { name: words.edit }))[index]!)
      const article = document.querySelectorAll<HTMLElement>('[data-comment-id]')[index]!
      const field = await within(article).findByPlaceholderText(words.editComment)
      await userEvent.clear(field)
      await userEvent.type(field, text)
      if (save) await userEvent.click(screen.getByRole('button', { name: words.save }))
    }
    await change(0, 'One changed')
    await change(1, 'Two changed')
    await change(2, 'Third draft', false)
    const reads = asked.length
    release['One changed']!()
    expect(await screen.findByRole('alert')).toHaveTextContent(words.saveFailed)
    await waitFor(() => expect(asked.length).toBe(reads + 1))
    release['Two changed']!()
    await waitFor(() => expect(asked.length).toBe(reads + 2))
    await new Promise((frame) => requestAnimationFrame(frame))
    const editor = () => screen.getByPlaceholderText(words.editComment)
    expect(editor()).toHaveValue('Third draft')
    await userEvent.click(screen.getByRole('button', { name: words.cancel }))
    await waitFor(() => expect(editor()).toHaveValue('One changed'))
    await userEvent.click(screen.getByRole('button', { name: words.cancel }))
    await waitFor(() => expect(editor()).toHaveValue('Two changed'))
    await userEvent.click(screen.getByRole('button', { name: words.cancel }))
    await waitFor(() => expect(screen.queryByPlaceholderText(words.editComment)).toBeNull())
  })

  it('keeps two failed edits that come back at the same moment', async () => {
    comments = [comment(1, ADMIN, 'One'), comment(2, ADMIN, 'Two'), comment(3, ADMIN, 'Three')]
    const release: Record<string, () => void> = {}
    for (const text of ['One changed', 'Two changed'])
      held.set(text, new Promise((done) => (release[text] = done)))
    const { words } = await setup()
    const change = async (index: number, text: string, save = true) => {
      await userEvent.click((await screen.findAllByRole('button', { name: words.edit }))[index]!)
      const article = document.querySelectorAll<HTMLElement>('[data-comment-id]')[index]!
      const field = await within(article).findByPlaceholderText(words.editComment)
      await userEvent.clear(field)
      await userEvent.type(field, text)
      if (save) await userEvent.click(screen.getByRole('button', { name: words.save }))
    }
    await change(0, 'One changed')
    await change(1, 'Two changed')
    await change(2, 'Third draft', false)
    const reads = asked.length
    release['One changed']!()
    release['Two changed']!()
    await waitFor(() => expect(asked.length).toBe(reads + 2))
    await new Promise((frame) => requestAnimationFrame(frame))
    const editor = () => screen.getByPlaceholderText(words.editComment)
    expect(editor()).toHaveValue('Third draft')
    await userEvent.click(screen.getByRole('button', { name: words.cancel }))
    await waitFor(() => expect(editor()).toHaveValue('One changed'))
    await userEvent.click(screen.getByRole('button', { name: words.cancel }))
    await waitFor(() => expect(editor()).toHaveValue('Two changed'))
  })

  it('skips a failed edit whose comment was deleted, and opens the next one', async () => {
    comments = [comment(1, ADMIN, 'One'), comment(2, ADMIN, 'Two'), comment(3, ADMIN, 'Three')]
    let release = () => {}
    held.set('One changed', new Promise((done) => (release = done)))
    const { words } = await setup()
    const edit = async (id: number, text: string, save = true) => {
      const article = document.querySelector<HTMLElement>(`[data-comment-id="${id}"]`)!
      await userEvent.click(within(article).getByRole('button', { name: words.edit }))
      const field = await within(article).findByPlaceholderText(words.editComment)
      await userEvent.clear(field)
      await userEvent.type(field, text)
      if (save) await userEvent.click(within(article).getByRole('button', { name: words.save }))
    }
    await edit(1, 'One changed')
    await edit(2, 'Two draft', false)
    comments = comments.filter(({ id }) => id !== 1)
    const reads = asked.length
    release()
    await waitFor(() => expect(asked.length).toBe(reads + 1))
    await waitFor(() => expect(document.querySelector('[data-comment-id="1"]')).toBeNull())
    await userEvent.click(screen.getByRole('button', { name: words.cancel }))
    await edit(3, 'Three changed')
    await waitFor(() =>
      expect(screen.getByPlaceholderText(words.editComment)).toHaveValue('Three changed'),
    )
  })

  it('opens a failed edit when the comment being edited is deleted meanwhile', async () => {
    comments = [comment(1, ADMIN, 'One'), comment(2, FELLOW, 'Two'), comment(3, ADMIN, 'Three')]
    let release = () => {}
    held.set('One changed', new Promise((done) => (release = done)))
    const { words } = await setup()
    const one = document.querySelector<HTMLElement>('[data-comment-id="1"]')!
    await userEvent.click(within(one).getByRole('button', { name: words.edit }))
    const field = await within(one).findByPlaceholderText(words.editComment)
    await userEvent.clear(field)
    await userEvent.type(field, 'One changed')
    await userEvent.click(within(one).getByRole('button', { name: words.save }))
    const three = document.querySelector<HTMLElement>('[data-comment-id="3"]')!
    await userEvent.click(within(three).getByRole('button', { name: words.edit }))
    await within(three).findByPlaceholderText(words.editComment)
    comments = comments.filter(({ id }) => id !== 3)
    release()
    await waitFor(() => expect(document.querySelector('[data-comment-id="3"]')).toBeNull())
    await waitFor(() =>
      expect(screen.getByPlaceholderText(words.editComment)).toHaveValue('One changed'),
    )
  })

  it('puts a reply that did not save back under its comment', async () => {
    comments = [comment(1, FELLOW, 'Still here')]
    const { words, field } = await setup()
    await screen.findByText('Still here')
    await userEvent.click(screen.getByRole('button', { name: words.reply }))
    refuse = true
    await userEvent.click(field)
    await userEvent.keyboard('Try me{Control>}{Enter}{/Control}')
    await waitFor(() => expect((field as HTMLTextAreaElement).value).toContain('Try me'))
    refuse = false
    await userEvent.click(field)
    await userEvent.keyboard('{Control>}{Enter}{/Control}')
    await waitFor(() => expect(sent).toHaveLength(2))
    expect(sent[1]!.body).toMatchObject({ parent: 1 })
  })

  it('keeps the text of a reply whose comment was deleted at the same moment', async () => {
    comments = [comment(1, FELLOW, 'Soon gone')]
    const { words, field } = await setup()
    await screen.findByText('Soon gone')
    await userEvent.click(screen.getByRole('button', { name: words.reply }))
    refuse = true
    comments = []
    await userEvent.click(field)
    await userEvent.keyboard('Too late{Control>}{Enter}{/Control}')
    expect(await screen.findByRole('alert')).toHaveTextContent(words.saveFailed)
    await waitFor(() => expect((field as HTMLTextAreaElement).value).toContain('Too late'))
    expect(screen.queryByText('Soon gone')).toBeNull()
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: words.cancelReply })).toBeNull(),
    )
  })

  const write = async (field: HTMLElement, body: string) => {
    await userEvent.click(field)
    await userEvent.keyboard(`${body}{Control>}{Enter}{/Control}`)
  }

  const holdBack = (body: string) => {
    let release!: () => void
    held.set(body, new Promise<void>((resolve) => (release = resolve)))
    return () => release()
  }

  it('mentions nobody for a typed name that two people have', async () => {
    namesakes = true
    const { field } = await setup()
    await write(field, '@Farid Fellow{Escape} hello')
    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]!.body).toMatchObject({ mentions: [] })
  })

  it('offers Reply and a reaction only on a saved comment', async () => {
    comments = [comment(1, FELLOW, 'Saved')]
    const release = holdBack('Not yet saved')
    const { words, field } = await setup()
    await screen.findByText('Saved')
    await write(field, 'Not yet saved')
    const unsaved = await screen.findByText('Not yet saved')
    await waitFor(() => expect(unsaved).toBeVisible())
    expect(screen.getAllByRole('button', { name: words.reply })).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: words.addReaction })).toHaveLength(1)
    release()
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: words.reply })).toHaveLength(2),
    )
    expect(screen.getAllByRole('button', { name: words.addReaction })).toHaveLength(2)
  })

  it('offers Retry when the read after a write fails, and recovers', async () => {
    const { words, field } = await setup()
    unreadable = true
    await write(field, 'Kept')
    const retry = await screen.findByRole('button', { name: words.retry })
    expect(screen.getByRole('alert')).toHaveTextContent(words.loadFailed)
    unreadable = false
    await userEvent.click(retry)
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    await waitFor(() => expect(screen.getByText('Kept')).toBeVisible())
  })

  it('keeps a comment on screen while a later write is still on its way', async () => {
    const first = holdBack('First')
    const second = holdBack('Second')
    const { field } = await setup()
    await write(field, 'First')
    await write(field, 'Second')
    await waitFor(() => expect(sent).toHaveLength(2))
    first()
    await waitFor(() => expect(comments).toHaveLength(1))
    await expect(
      waitFor(() => expect(screen.queryByText('Second')).toBeNull(), { timeout: 500 }),
    ).rejects.toThrow()
    expect(screen.getByText('Second')).toBeVisible()
    second()
    await waitFor(() => expect(comments).toHaveLength(2))
    await waitFor(() => expect(screen.getByText('First')).toBeVisible())
    await waitFor(() => expect(screen.getByText('Second')).toBeVisible())
  })

  it('reads right to left in Arabic and fits a phone', async () => {
    const { words } = await setup('ar')
    expect(screen.getByRole('region', { name: words.title })).toBeVisible()
    expect(getComputedStyle(screen.getByRole('region', { name: words.title })).direction).toBe(
      'rtl',
    )
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth)
  })

  const overlays = {
    drawer: (onOpenChange: (open: boolean) => void) => (
      <Drawer open onOpenChange={onOpenChange}>
        <DrawerContent title="Applicant">
          <ApplicantDiscussion application={101} choice="course:2" />
        </DrawerContent>
      </Drawer>
    ),
    sheet: (onOpenChange: (open: boolean) => void) => (
      <BottomSheet open onOpenChange={onOpenChange} title="Applicant">
        <ApplicantDiscussion application={101} choice="course:2" />
      </BottomSheet>
    ),
  }

  describe.each(['drawer', 'sheet'] as const)('inside the %s', (kind) => {
    const open = async () => {
      await page.viewport(390, 844)
      const onOpenChange = vi.fn()
      render(<IntlProvider locale="en">{overlays[kind](onOpenChange)}</IntlProvider>)
      const words = { ...messagesOf.en.Portal.applicants.comments, ...messagesOf.en.CommentThread }
      return { words, onOpenChange, field: await screen.findByPlaceholderText(words.placeholder) }
    }

    it('closes only the mention list on Escape, and keeps the draft', async () => {
      const { field, onOpenChange } = await open()
      await userEvent.click(field)
      await userEvent.keyboard('Hello @Far')
      await screen.findByRole('option', { name: /Farid Fellow/ })
      await userEvent.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
      expect(onOpenChange).not.toHaveBeenCalled()
      expect(field).toHaveValue('Hello @Far')
      await userEvent.keyboard('{Escape}')
      expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false)
    })

    it('cancels only the reply on Escape', async () => {
      comments = [comment(1, FELLOW, 'Saved')]
      const { words, onOpenChange } = await open()
      await userEvent.click(await screen.findByRole('button', { name: words.reply }))
      const cancel = await screen.findByRole('button', { name: words.cancelReply })
      await waitFor(() => expect(screen.getByPlaceholderText(words.placeholder)).toHaveFocus())
      await userEvent.keyboard('{Escape}')
      await removed(cancel)
      expect(onOpenChange).not.toHaveBeenCalled()
    })
  })
})
