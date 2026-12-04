import { render, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'

import '@/components/arc/foundation.css'

import type { Locale } from '@/i18n/routing'

import { IntlProvider, messagesOf } from '../../../testing/intl.test-utils'
import { mockNetwork } from '../../../testing/msw-browser.test-utils'
import { ApplicantDiscussion } from './applicant-discussion'
import type { Discussion, DiscussionComment } from './discussion'

const ADMIN = 1
const FELLOW = 2

let comments: DiscussionComment[] = []
let sent: { method: string; path: string; body: unknown }[] = []
let refuse = false

const comment = (id: number, author: number, body: string) =>
  ({
    id,
    parent: null,
    author,
    body,
    mentions: [],
    createdAt: new Date().toISOString(),
    edited: false,
  }) satisfies DiscussionComment

const thread = () =>
  ({
    me: ADMIN,
    people: [
      { id: ADMIN, name: 'Mona Admin', photo: null, fallbackSeed: 'a', mentionable: true },
      { id: FELLOW, name: 'Farid Fellow', photo: null, fallbackSeed: 'f', mentionable: true },
    ],
    comments,
  }) satisfies Discussion

mockNetwork(
  http.get('/api/applicant-comments/thread', () => HttpResponse.json(thread())),
  http.post('/api/applicant-comments', async ({ request }) => {
    const body = (await request.json()) as { body: string; mentions: number[] }
    sent.push({ method: 'POST', path: new URL(request.url).pathname, body })
    if (refuse) return new HttpResponse(null, { status: 403 })
    comments = [...comments, { ...comment(20, ADMIN, body.body), mentions: body.mentions }]
    return HttpResponse.json({ doc: { id: 20 } }, { status: 201 })
  }),
)

afterEach(() => {
  comments = []
  sent = []
  refuse = false
  document.documentElement.removeAttribute('dir')
})

const setup = async (locale: Locale = 'en') => {
  await page.viewport(390, 844)
  document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr'
  render(
    <IntlProvider locale={locale}>
      <ApplicantDiscussion application={101} choice="course:2" />
    </IntlProvider>,
  )
  const words = messagesOf[locale].Portal.applicants.comments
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
  })

  it('offers edit and delete on the reader’s own comment only, and no reaction', async () => {
    comments = [comment(1, ADMIN, 'Mine'), comment(2, FELLOW, 'Theirs')]
    const { words } = await setup()
    await screen.findByText('Theirs')
    expect(screen.getAllByRole('button', { name: words.edit })).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: words.delete })).toHaveLength(1)
    expect(screen.queryByRole('button', { name: /reaction/i })).toBeNull()
  })

  it('says a comment was not saved, and drops it', async () => {
    refuse = true
    const { words, field } = await setup()
    await userEvent.click(field)
    await userEvent.keyboard('Not for you{Control>}{Enter}{/Control}')
    expect(await screen.findByRole('alert')).toHaveTextContent(words.saveFailed)
    await waitFor(() => expect(screen.queryByText('Not for you')).toBeNull())
  })

  it('reads right to left in Arabic and fits a phone', async () => {
    const { words } = await setup('ar')
    expect(screen.getByRole('region', { name: words.title })).toBeVisible()
    expect(getComputedStyle(screen.getByRole('region', { name: words.title })).direction).toBe(
      'rtl',
    )
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth)
  })
})
