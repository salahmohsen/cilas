import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import axe from 'axe-core'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'

import '@/components/arc/foundation.css'
import '../../app/(frontend)/styles.css'

import { ToastStackProvider } from '@/components/arc/toast-stack/toast-stack'
import type { Locale } from '@/i18n/routing'
import { formatAmount } from '@/lib/pricing'
import { LiveRegion } from '@/portal/feedback/announce'
import { PendingProvider } from '@/portal/pending/pending-provider'

import {
  BrowserNavigation,
  createBrowserRouter,
} from '../../../testing/browser-navigation.test-utils'
import { IntlProvider, messagesOf } from '../../../testing/intl.test-utils'
import { emulateMedia } from '../../../testing/media.test-utils'
import { mockNetwork, nextImages } from '../../../testing/msw-browser.test-utils'
import { setClipboardAccess } from '../../../testing/clipboard.test-utils'
import { centerOf, mouse } from '../../../testing/pointer.test-utils'
import { ApplicantsBoard } from './applicants-board'
import { cardKey, type DeepLink } from './model'
import {
  COURSE,
  FALL_2025,
  PROGRAMME,
  sampleApplicants,
  type SampleDensity,
  type SampleViewer,
} from './samples.test-utils'

const moved: string[] = []
const moveNow = ({ request }: { request: Request }) => {
  moved.push(new URL(request.url).pathname)
  return HttpResponse.json({ ok: true, emailed: true })
}

const threadsAsked: (string | null)[] = []

mockNetwork(
  http.get('/api/users/me', () => HttpResponse.json({ user: null })),
  http.post('/api/form-submissions/:id/courses/:course/:move', moveNow),
  http.post('/api/form-submissions/:id/:move', moveNow),
  http.get('/api/applicant-comments/thread', ({ request }) => {
    threadsAsked.push(new URL(request.url).searchParams.get('choice'))
    return HttpResponse.json({ me: 1, people: [], comments: [] })
  }),
  nextImages(),
)

const saved = (emailed: boolean | null) => () => Response.json({ ok: true, emailed })

type Reply = () => Response | Promise<Response>

const decisions = (reply: Reply) => {
  const sent: { url: string; body: string }[] = []
  const fetcher: typeof fetch = async (url, init) => {
    sent.push({ url: String(url), body: String(init?.body) })
    return reply()
  }
  return { sent, fetcher }
}

const NOW = '2026-04-01T12:00:00.000Z'
const WAIT = { timeout: 10_000 }
const LOCALES: Locale[] = ['en', 'ar']

const salmaUnseen = cardKey(101, COURSE.unseen)
const salmaMasr = cardKey(101, COURSE.masr)
const salmaEcologies = cardKey(101, COURSE.ecologies)
const abdoUnseen = cardKey(102, COURSE.unseen)
const abdoMasr = cardKey(102, COURSE.masr)
const youssefUnseen = cardKey(104, COURSE.unseen)
const omarFailed = cardKey(108, COURSE.masr)
const faridaAccepted = cardKey(109, COURSE.ecologies)
const sherineFailed = cardKey(114, COURSE.unseen)

const tamerWaiting = cardKey(301, 'programme')
const salwaDeclined = cardKey(302, 'programme')
const adhamAccepted = cardKey(303, 'programme')
const nadineFailed = cardKey(304, 'programme')

const ABDO = 'عبد الرحمن محمد صلاح الدين المنصوري'
const SALMA = 'سلمى إبراهيم عبد الحميد الشاذلي'

let href = ''
beforeEach(() => {
  href = window.location.href
  moved.length = 0
})
afterEach(() => {
  window.history.replaceState(null, '', href)
  document.documentElement.removeAttribute('dir')
})

async function setup({
  locale = 'en',
  width = 1440,
  height = 900,
  viewer,
  density,
  programmes,
  link,
  activeCycle,
  undoMs = 30_000,
  reply = saved(true),
}: {
  locale?: Locale
  width?: number
  height?: number
  viewer?: SampleViewer
  density?: SampleDensity
  programmes?: boolean
  link?: Partial<DeepLink>
  activeCycle?: number
  undoMs?: number
  reply?: Reply
} = {}) {
  await page.viewport(width, height)
  document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr'
  const sample = sampleApplicants({ locale, viewer, density, programmes, now: NOW })
  const server = decisions(reply)
  const browser = createBrowserRouter()
  const board = (data: typeof sample.data) => (
    <BrowserNavigation browser={browser}>
      <IntlProvider locale={locale}>
        <ToastStackProvider>
          <LiveRegion />
          <PendingProvider fetcher={server.fetcher} undoMs={undoMs}>
            <ApplicantsBoard
              data={data}
              activeCycle={activeCycle ?? sample.activeCycle}
              admin={viewer !== 'fellow'}
              now={NOW}
              initial={{ application: null, subjects: [], ...link }}
            />
          </PendingProvider>
        </ToastStackProvider>
      </IntlProvider>
    </BrowserNavigation>
  )
  const { rerender } = render(board(sample.data))
  const refresh = (change: (data: typeof sample.data) => void = () => {}) => {
    const data = structuredClone(sample.data)
    change(data)
    rerender(board(data))
  }
  return { server, browser, refresh }
}

const every = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)]
const card = (key: string) => document.querySelector<HTMLElement>(`[data-board-item="${key}"]`)!
const trigger = (key: string) =>
  card(key).querySelector<HTMLElement>(':scope > [data-board-trigger]')!
const face = (key: string) => card(key).querySelector<HTMLElement>('[data-applicant-card]')!
const cards = () => every('[data-board-item]')
const list = (column: string) =>
  document.querySelector(`[data-board-column="${column}"]:not([data-slot="board-heading"])`)!
const keysIn = (column: string) =>
  [...list(column).querySelectorAll('[data-board-item]')].map((el) =>
    el.getAttribute('data-board-item'),
  )
const headings = () => every('h2[data-board-column]')
const focused = () =>
  document.activeElement
    ?.closest('[data-board-trigger]')
    ?.closest('[data-board-item]')
    ?.getAttribute('data-board-item')
const live = () => document.querySelector('[data-portal-live]')?.textContent
const ringed = (key: string) => trigger(key).matches(':focus-visible')
const overflow = () => document.documentElement.scrollWidth - window.innerWidth
const dialog = (name: string) => screen.findByRole('dialog', { name: new RegExp(name) }, WAIT)
const noDialog = (name: string) =>
  waitFor(() => expect(screen.queryByRole('dialog', { name: new RegExp(name) })).toBeNull(), WAIT)

const openMenu = async (key: string, name: string) => {
  await userEvent.click(within(card(key)).getByRole('button', { name: `Move ${name}` }))
  return screen.findByRole('menu', { name: `Move ${name}` })
}
const choose = async (key: string, name: string, item: string) => {
  const menu = await openMenu(key, name)
  await userEvent.click(within(menu).getByRole('menuitem', { name: item }))
}

const openCard = (key: string) => userEvent.click(trigger(key))

const filterButton = (field: RegExp) =>
  within(screen.getByRole('group', { name: 'Filters' })).getByRole('button', { name: field })
const rowsOf = (menu: HTMLElement) => [
  ...menu.querySelectorAll<HTMLElement>('[role="menuitemcheckbox"], [role="menuitemradio"]'),
]
const options = async (field: RegExp) => {
  await userEvent.click(filterButton(field))
  return rowsOf(await screen.findByRole('menu'))
}
const closeMenu = async () => {
  await userEvent.keyboard('{Escape}')
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
}
const pick = async (field: RegExp, option: RegExp) => {
  const rows = await options(field)
  await userEvent.click(rows.find((row) => option.test(row.textContent ?? ''))!)
  await closeMenu()
}

const drag = async (key: string, column: string) => {
  const start = centerOf(card(key))
  const end = centerOf(list(column))
  await mouse.down(start)
  await mouse.move({ x: start.x + 12, y: start.y + 12 })
  await mouse.move(end)
  await mouse.move({ x: end.x + 2, y: end.y + 2 })
  await mouse.up({ x: end.x + 2, y: end.y + 2 })
}

describe('applicants: board layout', () => {
  beforeEach(() => emulateMedia({ 'prefers-reduced-motion': 'no-preference' }))

  it.each(LOCALES)('shows three lanes of cards on a wide screen in %s', async (locale) => {
    await setup({ locale })
    const lanes = messagesOf[locale].Portal.applicants.lane
    expect(headings()).toHaveLength(3)
    for (const [index, title] of [lanes.pending, lanes.accepted, lanes.rejected].entries()) {
      expect(headings()[index]).toHaveTextContent(title)
      expect(headings()[index]!.textContent).not.toContain('/')
      expect(headings()[index]!.querySelector('svg')).toBeNull()
    }
    expect(cards()).toHaveLength(20)
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByRole('button', { name: /table/i })).toBeNull()
    expect(overflow()).toBeLessThanOrEqual(0)
  })

  it('counts in Arabic-Indic digits, in reading order, on an Arabic page', async () => {
    await setup({ locale: 'ar' })
    const count = headings()[0]!.querySelector('[data-size="inherit"]')!
    expect(count.firstElementChild!.textContent).toBe('١٢')
    const wheels = [...count.querySelectorAll<HTMLElement>('[aria-hidden="true"] > span')]
    expect(wheels.map((wheel) => wheel.firstElementChild!.textContent)).toEqual(['١', '٢'])
    expect(wheels[0]!.getBoundingClientRect().left).toBeLessThan(
      wheels[1]!.getBoundingClientRect().left,
    )
  })

  it('never puts a control inside a button', async () => {
    await setup()
    const controls = every('[data-board-item] :is(button, [role="button"])')
    expect(controls.length).toBeGreaterThan(20)
    for (const control of controls)
      expect(control.parentElement!.closest('button, [role="button"]')).toBeNull()
    expect(trigger(abdoUnseen)).toHaveAttribute('aria-label', ABDO)
  })

  it.each(LOCALES)('fits a phone and opens a bottom sheet in %s', async (locale) => {
    await setup({ locale, width: 390, height: 844 })
    expect(overflow()).toBeLessThanOrEqual(0)
    await openCard(salmaMasr)
    const sheet = await dialog(SALMA)
    const labels = messagesOf[locale].Portal.panel
    expect(within(sheet).getByRole('button', { name: labels.collapse })).toBeVisible()
    expect(overflow()).toBeLessThanOrEqual(0)
  })

  it('groups by course in swimlanes with sticky headers', async () => {
    await setup()
    expect(every('[data-course-name]').length).toBeGreaterThan(0)
    await userEvent.click(screen.getByRole('button', { name: 'Course', pressed: false }))
    await waitFor(() => expect(every('[data-board-row]:not([data-board-column])')).toHaveLength(3))
    const lane = every('[data-board-row]:not([data-board-column])')[0]!
    expect(lane).toHaveTextContent('Seeing the Unseen')
    expect(getComputedStyle(lane.querySelector('h3')!).position).toBe('sticky')
    expect(getComputedStyle(headings()[0]!).position).toBe('sticky')
    expect(every('[data-course-name]')).toHaveLength(0)
    await userEvent.click(screen.getByRole('button', { name: 'Status' }))
    await waitFor(() => expect(every('[data-board-row]:not([data-board-column])')).toHaveLength(0))
  })

  it.each([
    [1440, 900],
    [390, 844],
  ])('stays inside a %i pixel screen with forty cards', async (width, height) => {
    await setup({ density: 'stress', width, height })
    expect(cards()).toHaveLength(40)
    expect(overflow()).toBeLessThanOrEqual(0)
    for (const el of cards()) expect(el.scrollWidth).toBeLessThanOrEqual(el.clientWidth)
  })
})

describe('applicants: search and filters', () => {
  it('focuses search on a slash, filters as the reader types and clears', async () => {
    await setup()
    const search = screen.getByRole('searchbox', { name: 'Search applicants' })
    await userEvent.keyboard('/')
    expect(search).toHaveFocus()
    expect(search).toHaveValue('')
    await userEvent.keyboard('nour')
    await waitFor(() => expect(cards()).toHaveLength(2))
    await userEvent.click(screen.getByRole('button', { name: 'Clear search' }))
    await waitFor(() => expect(cards()).toHaveLength(20))
  })

  it('filters by fee reduction and course', async () => {
    await setup()
    await pick(/Fee reduction/, /Needs reduction/)
    await waitFor(() => expect(cards()).toHaveLength(5))
    await pick(/Course/, /Egypt vs Masr/)
    await waitFor(() => expect(cards()).toHaveLength(2))
    expect(every('[data-course-name]')).toHaveLength(0)
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }))
    await waitFor(() => expect(cards()).toHaveLength(20))
  })

  it('keeps the menu open after a pick, and the pick again clears the field', async () => {
    await setup()
    const needs = async () => rowsOf(await screen.findByRole('menu'))[0]!
    await userEvent.click(filterButton(/Fee reduction/))
    await userEvent.click(await needs())
    await waitFor(() => expect(cards()).toHaveLength(5))
    expect(await needs()).toHaveAttribute('aria-checked', 'true')
    expect(await needs()).toHaveTextContent('5')
    await userEvent.click(await needs())
    await waitFor(() => expect(cards()).toHaveLength(20))
    await closeMenu()
  })

  it('keeps every filter in the address, and opens with them again', async () => {
    await setup()
    await userEvent.keyboard('/')
    await userEvent.keyboard('a')
    await pick(/Fee reduction/, /Needs reduction/)
    await pick(/Cycle/, /Fall 2025/)
    const query = new URL(window.location.href).searchParams
    expect([query.get('q'), query.get('fee'), query.get('cycle')]).toEqual([
      'a',
      'needs',
      String(FALL_2025),
    ])
    const shown = cards().length
    cleanup()
    await setup()
    expect(screen.getByRole('searchbox', { name: 'Search applicants' })).toHaveValue('a')
    expect(cards()).toHaveLength(shown)
    expect(filterButton(/Cycle/)).toHaveTextContent('Fall 2025')
  })

  it('widens within a filter, narrows across filters and shows the count on the button', async () => {
    await setup()
    await pick(/Course/, /Egypt vs Masr/)
    const one = cards().length
    expect(filterButton(/Course/)).toHaveTextContent('Egypt vs Masr')
    await pick(/Course/, /Seeing the Unseen/)
    expect(cards().length).toBeGreaterThan(one)
    const course = filterButton(/Course/)
    expect(course).toHaveAccessibleName('Course, 2 selected')
    expect(course.textContent).toBe('2Course')
    expect(new URL(window.location.href).search).toContain(`course=${COURSE.masr},${COURSE.unseen}`)
    const both = cards().length
    await pick(/Fee reduction/, /Needs reduction/)
    expect(cards().length).toBeLessThan(both)
  })

  it('keeps the columns when nothing matches, and one Clear filters restores them', async () => {
    await setup()
    await userEvent.keyboard('/')
    await userEvent.keyboard('zzzz')
    await waitFor(() => expect(cards()).toHaveLength(0))
    expect(headings()).toHaveLength(3)
    expect(screen.getAllByText('No applicant matches.')).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    await waitFor(() => expect(cards()).toHaveLength(20))
    expect(screen.getByRole('searchbox', { name: 'Search applicants' })).toHaveValue('')
  })

  it('keeps a picked active cycle beside a linked application, through a reload', async () => {
    window.history.replaceState(null, '', '?application=201')
    await setup()
    await pick(/Cycle/, /Fall 2025/)
    await pick(/Cycle/, /Spring 2026/)
    expect(new URL(window.location.href).searchParams.get('cycle')).not.toBeNull()
    cleanup()
    await setup({ link: { application: 201 } })
    await waitFor(() => expect(cards()).toHaveLength(20))
  })

  it('keeps an active cycle with no applications through a reload', async () => {
    window.history.replaceState(null, '', '?cycle=999999')
    await setup({ activeCycle: 999999, link: { application: 201 } })
    await waitFor(() => expect(cards()).toHaveLength(0))
  })

  it('names a card with no name by its email', async () => {
    const { refresh } = await setup()
    refresh((data) => {
      data.applications.find(({ id }) => id === 104)!.name = ''
    })
    const email = sampleApplicants({ locale: 'en', now: NOW }).data.applications.find(
      ({ id }) => id === 104,
    )!.email
    await waitFor(() => expect(trigger(youssefUnseen)).toHaveAccessibleName(email))
  })

  it('opens on the active cycle and looks up the archived one', async () => {
    await setup()
    expect(screen.queryByText('Rana Sobhy')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull()
    await pick(/Cycle/, /Fall 2025/)
    await waitFor(() => expect(cards()).toHaveLength(3))
    expect(screen.getByText('Rana Sobhy')).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }))
    await waitFor(() => expect(cards()).toHaveLength(20))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull())
  })
})

describe('applicants: decisions', () => {
  it('offers only the legal moves in a card menu', async () => {
    await setup()
    const moves = async (key: string, name: string) => {
      const menu = await openMenu(key, name)
      const items = within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent)
      await userEvent.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByRole('menu', { name: `Move ${name}` })).toBeNull())
      return items
    }
    expect(await moves(youssefUnseen, 'Youssef Adel')).toEqual(['Accept', 'Decline'])
    expect(await moves(faridaAccepted, 'Farida Nabil')).toEqual([
      'Reopen (Waiting)',
      'Email already sent',
    ])
    expect(await moves(omarFailed, 'Omar Shafik')).toEqual(['Reopen (Waiting)'])
  })

  it('holds an accept for the undo window, pauses it and takes it back', async () => {
    await setup()
    await choose(abdoUnseen, ABDO, 'Accept')
    await waitFor(() => expect(face(abdoUnseen)).toHaveAttribute('aria-busy', 'true'), WAIT)
    expect(keysIn('accepted')[0]).toBe(abdoUnseen)
    expect(screen.queryByRole('dialog', { name: new RegExp(ABDO) })).toBeNull()
    await expect.poll(focused, WAIT).toBe(abdoMasr)
    await expect
      .poll(() => face(abdoUnseen).textContent, WAIT)
      .toMatch(/Accepting\. Email in \d+ s/)

    await userEvent.hover(card(abdoUnseen))
    await expect.poll(() => face(abdoUnseen).textContent, WAIT).toContain('Paused. Email waits.')
    await userEvent.unhover(card(abdoUnseen))
    await expect.poll(() => face(abdoUnseen).textContent, WAIT).toContain('Accepting.')

    trigger(abdoUnseen).focus()
    await expect.poll(() => face(abdoUnseen).textContent, WAIT).toContain('Paused. Email waits.')

    await userEvent.click(within(card(abdoUnseen)).getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(keysIn('pending')).toContain(abdoUnseen), WAIT)
    expect(face(abdoUnseen)).not.toHaveAttribute('aria-busy')
    await expect.poll(live, WAIT).toBe(`Undone. ${ABDO} is back in Waiting.`)
    await expect.poll(focused, WAIT).toBe(abdoUnseen)
  })

  it('undoes with Escape on the waiting card', async () => {
    await setup()
    await choose(youssefUnseen, 'Youssef Adel', 'Decline')
    await expect.poll(focused, WAIT).toBe(cardKey(105, COURSE.unseen))
    expect(keysIn('rejected')[0]).toBe(youssefUnseen)
    trigger(youssefUnseen).focus()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(keysIn('pending')).toContain(youssefUnseen), WAIT)
  })

  it('sends the email when the window closes', async () => {
    const { server, browser } = await setup({ undoMs: 600 })
    await choose(youssefUnseen, 'Youssef Adel', 'Accept')
    await expect.poll(() => face(youssefUnseen).textContent, WAIT).toContain('Email sent')
    expect(face(youssefUnseen).querySelector('[data-contribution]')).toBeNull()
    expect(face(youssefUnseen)).not.toHaveAttribute('aria-busy')
    expect(keysIn('accepted')).toContain(youssefUnseen)
    await expect.poll(live, WAIT).toBe('Email sent')
    expect(server.sent).toEqual([
      { url: `/api/form-submissions/104/courses/${COURSE.unseen}/accept`, body: '{}' },
    ])
    expect(browser.refreshes).toBeGreaterThan(0)
  })

  it('says Decided when the server saved it and sent nothing', async () => {
    await setup({ undoMs: 600, reply: saved(null) })
    await choose(youssefUnseen, 'Youssef Adel', 'Decline')
    await expect.poll(() => face(youssefUnseen).textContent, WAIT).toContain('Decided')
    expect(face(youssefUnseen)).not.toHaveTextContent('Email sent')
    await expect.poll(live, WAIT).toBe('Decided')
  })

  it('keeps a decision through a refresh, until the server verdict changes away from it', async () => {
    const { refresh } = await setup({ undoMs: 600 })
    await choose(youssefUnseen, 'Youssef Adel', 'Accept')
    await expect.poll(() => face(youssefUnseen).textContent, WAIT).toContain('Email sent')
    refresh()
    expect(keysIn('accepted')).toContain(youssefUnseen)
    refresh((data) => {
      data.applications
        .find(({ id }) => id === 104)!
        .choices.find(({ course }) => course === COURSE.unseen)!.decision = 'accepted'
    })
    expect(keysIn('accepted')).toContain(youssefUnseen)
    expect(face(youssefUnseen)).toHaveTextContent('Email sent')
    refresh()
    await expect.poll(() => keysIn('pending'), WAIT).toContain(youssefUnseen)
  })

  it('says another admin decided first when the server refuses', async () => {
    const { browser } = await setup({
      undoMs: 600,
      reply: () => Response.json({ error: 'This course already has a decision.' }, { status: 400 }),
    })
    await choose(youssefUnseen, 'Youssef Adel', 'Accept')
    await expect.poll(live, WAIT).toBe('Another admin decided first.')
    expect(keysIn('pending')).toContain(youssefUnseen)
    expect(face(youssefUnseen)).toHaveTextContent('Another admin decided first.')
    expect(browser.refreshes).toBeGreaterThan(0)
  })

  it('keeps an unsaved decision, tries it again and lets it go', async () => {
    let resolveAgain: (() => void) | undefined
    const again = new Promise<void>((resolve) => {
      resolveAgain = resolve
    })
    let tries = 0
    const { server } = await setup({
      undoMs: 600,
      reply: () => {
        tries += 1
        if (tries === 2) resolveAgain?.()
        throw new TypeError('offline')
      },
    })
    await choose(youssefUnseen, 'Youssef Adel', 'Accept')
    await expect
      .poll(() => face(youssefUnseen).textContent, WAIT)
      .toContain('Not saved. Try again.')
    await userEvent.click(within(card(youssefUnseen)).getByRole('button', { name: 'Try again' }))
    await again
    await expect
      .poll(() => face(youssefUnseen).textContent, WAIT)
      .toContain('Not saved. Try again.')
    await userEvent.click(within(card(youssefUnseen)).getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(face(youssefUnseen)).not.toHaveAttribute('aria-busy'), WAIT)
    expect(keysIn('pending')).toContain(youssefUnseen)
    expect(server.sent).toHaveLength(2)
  })

  it('sends the decision all the same when Undo is pressed as it is on its way', async () => {
    let answer!: (response: Response) => void
    const held = new Promise<Response>((resolve) => {
      answer = resolve
    })
    const { server } = await setup({ undoMs: 600, reply: () => held })
    await choose(youssefUnseen, 'Youssef Adel', 'Accept')
    await waitFor(() => expect(server.sent).toHaveLength(1), WAIT)
    await openCard(youssefUnseen)
    const panel = await dialog('Youssef Adel')
    const undo = within(panel).getByRole('button', { name: 'Undo' })
    expect(undo).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(undo)
    answer(Response.json({ ok: true, emailed: true }))
    await expect.poll(() => face(youssefUnseen).textContent, WAIT).toContain('Email sent')
    expect(keysIn('accepted')).toContain(youssefUnseen)
    expect(server.sent).toHaveLength(1)
  })

  it('keeps a waiting card in its lane on a phone until the window closes', async () => {
    await setup({ width: 390, height: 844, undoMs: 1500 })
    await choose(salmaMasr, SALMA, 'Accept')
    await waitFor(() => expect(face(salmaMasr)).toHaveAttribute('aria-busy', 'true'), WAIT)
    expect(keysIn('pending')).toContain(salmaMasr)
    await waitFor(() => expect(keysIn('accepted')).toContain(salmaMasr), WAIT)
  })

  it('reopens at once and sends no email', async () => {
    await setup()
    await choose(faridaAccepted, 'Farida Nabil', 'Reopen (Waiting)')
    await waitFor(() => expect(keysIn('pending')).toContain(faridaAccepted), WAIT)
    expect(face(faridaAccepted)).not.toHaveAttribute('aria-busy')
    await expect.poll(live, WAIT).toBe('Reopened. No email sent.')
    await expect.poll(focused, WAIT).toBe(faridaAccepted)
    expect(moved).toEqual([`/api/form-submissions/109/courses/${COURSE.ecologies}/reopen`])
  })

  it('sends a failed email again', async () => {
    await setup()
    expect(face(omarFailed)).toHaveTextContent('Email failed')
    await userEvent.click(within(card(omarFailed)).getByRole('button', { name: /Send again/ }))
    await waitFor(() => expect(face(omarFailed)).toHaveTextContent('Email sent'))
    expect(face(omarFailed)).not.toHaveTextContent('Email failed')
    await expect.poll(live, WAIT).toBe('Email sent')
    expect(screen.queryByRole('dialog', { name: /Omar Shafik/ })).toBeNull()
    expect(moved).toEqual([`/api/form-submissions/108/courses/${COURSE.masr}/resend`])
  })

  it('keeps the retry on a card whose email did not go out', async () => {
    await setup({ undoMs: 600, reply: saved(false) })
    await choose(youssefUnseen, 'Youssef Adel', 'Accept')
    await expect.poll(() => face(youssefUnseen).textContent, WAIT).toContain('Email failed')
    expect(face(youssefUnseen)).not.toHaveTextContent('Email sent')
    expect(face(youssefUnseen)).not.toHaveAttribute('aria-busy')
    expect(
      within(card(youssefUnseen)).getByRole('button', { name: 'Email failed · Send again' }),
    ).toBeVisible()
    await expect.poll(live, WAIT).toBe('Email failed')
  })

  it.each(LOCALES)(
    'keeps a failed card footer to two items on one line on a phone in %s',
    async (locale) => {
      await setup({ locale, width: 390, height: 844 })
      const words = messagesOf[locale].Portal.applicants.card
      const foot = face(sherineFailed).querySelector<HTMLElement>('[data-card-foot]')!
      expect(foot.children).toHaveLength(2)
      const retry = within(foot).getByRole('button', { name: words.failedSendAgain })
      const [first, second] = [...foot.children].map((item) => {
        const box = item.getBoundingClientRect()
        return box.top + box.height / 2
      })
      expect(Math.abs(first! - second!)).toBeLessThan(2)
      const text = retry.querySelector('span')!
      expect(text.scrollWidth).toBeLessThanOrEqual(text.clientWidth)
      expect(text.getBoundingClientRect().height).toBeLessThan(
        2 * Number.parseFloat(getComputedStyle(text).fontSize),
      )
      expect(foot.scrollWidth).toBeLessThanOrEqual(foot.clientWidth)
    },
  )

  it.each(LOCALES)(
    'shows a failed email’s retry whole in a narrow column in %s',
    async (locale) => {
      await setup({ locale, width: 700 })
      const words = messagesOf[locale].Portal.applicants.card
      const foot = face(sherineFailed).querySelector<HTMLElement>('[data-card-foot]')!
      const retry = within(foot).getByRole('button', { name: words.failedSendAgain })
      const text = retry.querySelector('span')!
      expect(text.scrollWidth).toBeLessThanOrEqual(text.clientWidth)
      expect(foot.scrollWidth).toBeLessThanOrEqual(foot.clientWidth)
    },
  )

  it('cuts an Arabic name at its own end on an English page', async () => {
    await setup()
    const name = [...face(abdoUnseen).querySelectorAll<HTMLElement>('[dir="auto"]')].find(
      (element) => element.textContent === ABDO,
    )!
    expect(getComputedStyle(name).direction).toBe('rtl')
  })

  it('draws no focus ring on the next card after a menu click', async () => {
    await setup()
    await choose(abdoUnseen, ABDO, 'Accept')
    await expect.poll(focused, WAIT).toBe(abdoMasr)
    expect(ringed(abdoMasr)).toBe(false)
  })

  it('draws no focus ring on the next card after a pointer drop', async () => {
    await setup()
    await drag(abdoUnseen, 'accepted')
    await expect.poll(focused, WAIT).toBe(abdoMasr)
    expect(ringed(abdoMasr)).toBe(false)
  })

  it('keeps the focus ring on the next card after a keyboard decision', async () => {
    await setup()
    within(card(abdoUnseen))
      .getByRole('button', { name: `Move ${ABDO}` })
      .focus()
    await userEvent.keyboard('{Enter}')
    const menu = await screen.findByRole('menu', { name: `Move ${ABDO}` })
    await waitFor(
      () => expect(within(menu).getByRole('menuitem', { name: 'Accept' })).toHaveFocus(),
      WAIT,
    )
    await userEvent.keyboard('{Enter}')
    await expect.poll(focused, WAIT).toBe(abdoMasr)
    expect(ringed(abdoMasr)).toBe(true)
  })

  it('decides by dragging a waiting card', async () => {
    await setup()
    await drag(abdoUnseen, 'accepted')
    await waitFor(() => expect(face(abdoUnseen)).toHaveAttribute('aria-busy', 'true'), WAIT)
    expect(keysIn('accepted')[0]).toBe(abdoUnseen)
  })

  it('refuses a drop from Accepted to Declined', async () => {
    await setup()
    await drag(salmaUnseen, 'rejected')
    await expect.poll(live, WAIT).toBe('Reopen it first.')
    expect(keysIn('accepted')).toContain(salmaUnseen)
    expect(keysIn('rejected')).not.toContain(salmaUnseen)
  })
})

describe('applicants: one applicant, several courses', () => {
  it('previews the other choices from the courses link', async () => {
    await setup()
    await userEvent.click(within(card(salmaMasr)).getByRole('button', { name: '3 courses' }))
    const preview = await screen.findByRole('tooltip', undefined, WAIT)
    expect(preview).toHaveTextContent('Seeing the Unseen')
    expect(preview).toHaveTextContent('Accepted')
    expect(preview).toHaveTextContent('Urban Ecologies')
    expect(preview).toHaveTextContent('Declined')
    expect(screen.queryByRole('dialog', { name: new RegExp(SALMA) })).toBeNull()
  })

  it('marks the sibling cards on hover and on focus', async () => {
    await setup()
    await userEvent.hover(card(salmaMasr))
    await waitFor(() => expect(face(salmaUnseen)).toHaveAttribute('data-sibling-highlight', 'true'))
    expect(face(salmaEcologies)).toHaveAttribute('data-sibling-highlight', 'true')
    expect(face(salmaMasr)).not.toHaveAttribute('data-sibling-highlight')
    expect(face(abdoUnseen)).not.toHaveAttribute('data-sibling-highlight')
    await userEvent.unhover(card(salmaMasr))
    await waitFor(() => expect(face(salmaUnseen)).not.toHaveAttribute('data-sibling-highlight'))
    trigger(abdoMasr).focus()
    await waitFor(() => expect(face(abdoUnseen)).toHaveAttribute('data-sibling-highlight', 'true'))
  })

  it('switches choice inside the same panel', async () => {
    await setup()
    await openCard(salmaMasr)
    const panel = await dialog(SALMA)
    await expect.poll(() => threadsAsked.at(-1), WAIT).toBe(`course:${COURSE.masr}`)
    await userEvent.click(within(panel).getByRole('button', { name: /Seeing the Unseen/ }))
    await expect.poll(() => threadsAsked.at(-1), WAIT).toBe(`course:${COURSE.unseen}`)
    await waitFor(() =>
      expect(within(panel).getByRole('heading', { level: 3 })).toHaveTextContent(
        'Seeing the Unseen',
      ),
    )
    expect(within(panel).getByRole('button', { name: 'Reopen' })).toBeVisible()
  })
})

describe('applicants: panel', () => {
  it('walks the queue and shows the read-only application', async () => {
    await setup()
    await openCard(salmaMasr)
    const first = await dialog(SALMA)
    expect(within(first).getByRole('button', { name: 'Previous applicant' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
    expect(first).not.toHaveTextContent('1 of 20')
    expect(within(first).getByRole('group', { name: '1 of 20' })).toContainElement(
      within(first).getByRole('button', { name: 'Next applicant' }),
    )
    expect(within(first).getAllByRole('region', { name: 'Egypt vs Masr' })).toHaveLength(1)
    expect(first.querySelector('form[data-review]')).not.toBeNull()
    expect(within(first).getByDisplayValue('salma.shazly@example.com')).toBeDisabled()
    await userEvent.click(within(first).getByRole('button', { name: 'Next applicant' }))
    const second = await dialog(ABDO)
    await waitFor(() =>
      expect(within(second).getByDisplayValue('abdelrahman.mansoury@example.com')).toBeDisabled(),
    )
    expect(new URL(window.location.href).searchParams.get('application')).toBe('102')
    await userEvent.keyboard('{Escape}')
    await noDialog(ABDO)
    await expect.poll(focused, WAIT).toBe(abdoUnseen)
    expect(new URL(window.location.href).searchParams.has('application')).toBe(false)
  })

  it('shows the answers as the public Apply page does, under quiet status tags', async () => {
    await setup()
    await openCard(salmaMasr)
    const panel = await dialog(SALMA)
    const email = within(panel).getByDisplayValue('salma.shazly@example.com')
    expect(email.closest('.pub-form')).not.toBeNull()
    expect(getComputedStyle(email).fontSize).toBe('16px')
    expect(getComputedStyle(email).borderTopLeftRadius).toBe('2px')
    const tags = panel.querySelectorAll('[data-status-badge]')
    expect(tags.length).toBeGreaterThan(0)
    for (const tag of tags) expect(getComputedStyle(tag).backgroundColor).toBe('rgba(0, 0, 0, 0)')
  })

  it('keeps the choice the panel switched to in the address, and opens it again', async () => {
    await setup()
    await openCard(salmaMasr)
    const panel = await dialog(SALMA)
    const others = within(panel).getByRole('region', { name: /Other choices/ })
    await userEvent.click(within(others).getByRole('button', { name: /Unseen/ }))
    const query = () => new URL(window.location.href).searchParams
    await expect.poll(() => query().get('choice'), WAIT).toBe(`course:${COURSE.unseen}`)
    expect(query().has('course')).toBe(false)
    cleanup()
    await setup({ link: { application: 101, choice: `course:${COURSE.unseen}` } })
    const again = await dialog(SALMA)
    expect(again.querySelector('h3')).toHaveTextContent(/Unseen/)
  })

  it('copies a link to the very card the panel shows', async () => {
    await setClipboardAccess('granted')
    await setup()
    await openCard(salmaMasr)
    const panel = await dialog(SALMA)
    const copied = async () => {
      await userEvent.click(within(panel).getByRole('button', { name: 'Copy link' }))
      return new URL(await navigator.clipboard.readText())
    }
    const nav = within(panel).getByRole('group', { name: /of/ })
    expect(nav).toContainElement(within(panel).getByRole('button', { name: 'Copy link' }))
    expect(within(panel).getByRole('button', { name: 'Copy link' })).not.toHaveTextContent(
      'Copy link',
    )
    const first = await copied()
    expect(first.pathname).toBe('/en/tower/applicants')
    expect([...first.searchParams]).toEqual([
      ['application', '101'],
      ['choice', `course:${COURSE.masr}`],
    ])
    const others = within(panel).getByRole('region', { name: /Other choices/ })
    await userEvent.click(within(others).getByRole('button', { name: /Unseen/ }))
    await waitFor(() => expect(panel.querySelector('h3')).toHaveTextContent(/Unseen/))
    expect((await copied()).searchParams.get('choice')).toBe(`course:${COURSE.unseen}`)
  })

  it('names the card in the address as the panel steps through the queue', async () => {
    await setup()
    await openCard(salmaMasr)
    const panel = await dialog(SALMA)
    const query = () => new URL(window.location.href).searchParams
    const at = () => `${query().get('application')} ${query().get('choice')}`
    const before = at()
    await userEvent.click(within(panel).getByRole('button', { name: 'Next applicant' }))
    await expect.poll(at, WAIT).not.toBe(before)
    await userEvent.click(screen.getByRole('button', { name: 'Previous applicant' }))
    await expect.poll(at, WAIT).toBe(before)
  })

  it.each([
    [1440, 900, 'en'],
    [1440, 900, 'ar'],
    [390, 844, 'en'],
    [390, 844, 'ar'],
  ] as const)(
    'keeps previous, next and Copy link beside the close button on a %i by %i screen in %s',
    async (width, height, locale) => {
      await setup({ width, height, locale })
      await openCard(salmaMasr)
      const panel = await dialog(SALMA)
      const nav = within(panel).getByRole('group', { name: locale === 'ar' ? /^١ من / : /^1 of / })
      const close = within(panel).getByRole('button', { name: locale === 'ar' ? 'إغلاق' : 'Close' })
      const title = within(panel).getByRole('heading', { level: 2, name: SALMA })
      const [navBox, closeBox, titleBox] = [nav, close, title].map((el) =>
        el.getBoundingClientRect(),
      )
      expect(
        Math.abs(navBox.top + navBox.height / 2 - (closeBox.top + closeBox.height / 2)),
      ).toBeLessThan(2)
      if (locale === 'ar') expect(navBox.left).toBeGreaterThanOrEqual(closeBox.right)
      else expect(navBox.right).toBeLessThanOrEqual(closeBox.left)
      if (locale === 'ar') expect(titleBox.left).toBeGreaterThanOrEqual(navBox.right)
      else expect(titleBox.right).toBeLessThanOrEqual(navBox.left)
      let scroller = panel.querySelector('form[data-review]')!.parentElement!
      while (!/auto|scroll/.test(getComputedStyle(scroller).overflowY))
        scroller = scroller.parentElement!
      scroller.scrollTop = 300
      await expect.poll(() => scroller.scrollTop, WAIT).toBeGreaterThan(100)
      expect(Math.abs(nav.getBoundingClientRect().top - navBox.top)).toBeLessThan(1)
    },
  )

  it('keeps the native radios of the read-only form hidden', async () => {
    await setup()
    await openCard(salmaMasr)
    const panel = await dialog(SALMA)
    const radios = [
      ...panel.querySelectorAll<HTMLInputElement>('form[data-review] input[type="radio"]'),
    ]
    expect(radios).toHaveLength(2)
    for (const radio of radios) {
      expect(radio).toBeDisabled()
      expect(getComputedStyle(radio).opacity).toBe('0')
    }
    expect(radios.filter((radio) => radio.checked)).toHaveLength(1)
  })

  it('opens the application a shared address names', async () => {
    await setup({ link: { application: 102 } })
    const opened = await dialog(ABDO)
    await waitFor(() => expect(opened).toBeVisible())
  })

  it('closes on a decision, starts the countdown and moves focus on', async () => {
    await setup()
    await openCard(abdoUnseen)
    const panel = await dialog(ABDO)
    await userEvent.click(within(panel).getByRole('button', { name: 'Accept' }))
    await noDialog(ABDO)
    await waitFor(() => expect(face(abdoUnseen)).toHaveAttribute('aria-busy', 'true'), WAIT)
    await expect.poll(focused, WAIT).toBe(abdoMasr)
    await expect
      .poll(() => face(abdoUnseen).textContent, WAIT)
      .toMatch(/Accepting\. Email in \d+ s/)
  })
})

describe('applicants: axe', () => {
  afterEach(() => {
    delete document.documentElement.dataset.theme
    document.body.removeAttribute('style')
  })

  const violations = async () =>
    (
      await axe.run(document.body, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      })
    ).violations.map(({ id, nodes }) => ({ id, nodes: nodes.map((n) => n.target.join(' ')) }))

  it.each(['light', 'dark'] as const)(
    'finds nothing on the board or in the open panel, %s',
    async (theme) => {
      document.documentElement.dataset.theme = theme
      document.body.style.background = 'var(--background)'
      document.body.style.color = 'var(--foreground)'
      await setup()
      expect(await violations()).toEqual([])
      await openCard(salmaMasr)
      await dialog(SALMA)
      expect(await violations()).toEqual([])
    },
  )
})

describe('applicants: Fellow', () => {
  it('reads their own courses, with the money and no way to decide', async () => {
    await setup({ viewer: 'fellow' })
    expect(screen.getByText(messagesOf.en.Portal.applicants.fellowIntro)).toBeVisible()
    expect(cards()).toHaveLength(15)
    expect(every(`[data-board-item$=":${COURSE.ecologies}"]`)).toHaveLength(0)
    expect(screen.queryByRole('button', { name: /^Move / })).toBeNull()
    expect(screen.queryByRole('button', { name: /courses$/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Send again/ })).toBeNull()
    expect(every('[data-draggable]')).toHaveLength(0)
    expect(face(abdoUnseen)).toHaveTextContent(`Fee reduction · ${formatAmount(800, 'en')}`)

    await userEvent.hover(card(salmaMasr))
    expect(every('[data-sibling-highlight]')).toHaveLength(0)
    await drag(abdoUnseen, 'accepted')
    expect(keysIn('pending')).toContain(abdoUnseen)
    expect(face(abdoUnseen)).not.toHaveAttribute('aria-busy')

    const courses = (await options(/Course/)).map((row) => row.textContent).join()
    expect(courses).toContain('Egypt vs Masr')
    expect(courses).not.toContain('Urban Ecologies')
    await closeMenu()

    await openCard(abdoUnseen)
    const panel = await dialog(ABDO)
    expect(within(panel).queryByRole('button', { name: /Accept|Decline|Reopen/ })).toBeNull()
    expect(panel).toHaveTextContent(formatAmount(800, 'en'))
    expect(panel).not.toHaveTextContent('Other choices in this application')
  })
})

describe('applicants: programme applications', () => {
  it('shows them in the same lanes, with a badge and no money', async () => {
    await setup({ programmes: true })
    expect(cards()).toHaveLength(24)
    expect(keysIn('pending')).toContain(tamerWaiting)
    expect(keysIn('rejected')).toContain(salwaDeclined)
    expect(keysIn('accepted')).toContain(adhamAccepted)
    expect(face(tamerWaiting)).toHaveTextContent('Bridge Programme')
    expect(within(face(tamerWaiting)).getByText('Programme')).toBeVisible()
    expect(face(tamerWaiting).querySelector('[data-contribution]')).toBeNull()
  })

  it.each([
    ['Accept', 'accept'],
    ['Decline', 'reject'],
  ])('sends %s for the whole application', async (item, move) => {
    const { server } = await setup({ programmes: true, undoMs: 600 })
    await choose(tamerWaiting, 'Tamer Bahgat', item)
    await expect.poll(() => face(tamerWaiting).textContent, WAIT).toContain('Email sent')
    expect(server.sent).toEqual([{ url: `/api/form-submissions/301/${move}`, body: '{}' }])
  })

  it('reopens a declined one at once', async () => {
    await setup({ programmes: true })
    await choose(salwaDeclined, 'Salwa Ramzy', 'Reopen (Waiting)')
    await waitFor(() => expect(keysIn('pending')).toContain(salwaDeclined), WAIT)
    expect(moved).toEqual(['/api/form-submissions/302/reopen'])
  })

  it('does not reopen an accepted one, from the menu, a drag or the panel', async () => {
    await setup({ programmes: true })
    const menu = await openMenu(adhamAccepted, 'Adham Lotfy')
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual(['Email already sent'])
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
    expect(within(card(nadineFailed)).queryByRole('button', { name: /^Move / })).toBeNull()

    await drag(adhamAccepted, 'pending')
    await expect
      .poll(live, WAIT)
      .toBe('Accepted programme applications have a membership. Remove it in Memberships.')
    expect(keysIn('accepted')).toContain(adhamAccepted)

    await openCard(adhamAccepted)
    const panel = await dialog('Adham Lotfy')
    expect(within(panel).queryByRole('button', { name: 'Reopen' })).toBeNull()
    expect(moved).toEqual([])
  })

  it('sends a failed programme email again', async () => {
    await setup({ programmes: true })
    await userEvent.click(within(card(nadineFailed)).getByRole('button', { name: /Send again/ }))
    await waitFor(() => expect(face(nadineFailed)).toHaveTextContent('Email sent'))
    expect(moved).toEqual(['/api/form-submissions/304/resend'])
  })

  it('shows the application read-only, with no courses', async () => {
    await setup({ programmes: true })
    await openCard(tamerWaiting)
    const panel = await dialog('Tamer Bahgat')
    expect(panel.querySelector('form[data-review]')).not.toBeNull()
    expect(within(panel).getByDisplayValue('tamer@example.com')).toBeDisabled()
    expect(panel.querySelector('.apply-course-card')).toBeNull()
  })

  it('filters and groups by programme, apart from a course with the same id', async () => {
    expect(PROGRAMME.bridge).toBe(COURSE.unseen)
    await setup({ programmes: true })
    await pick(/Course/, /Bridge Programme/)
    await waitFor(() => expect(cards()).toHaveLength(4))
    expect(new URL(window.location.href).searchParams.get('programme')).toBe('1')
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }))
    await waitFor(() => expect(cards()).toHaveLength(24))
    await userEvent.click(screen.getByRole('button', { name: 'Course', pressed: false }))
    await waitFor(() => expect(every('[data-board-row]:not([data-board-column])')).toHaveLength(4))
    expect(every('[data-board-row]:not([data-board-column])')[3]).toHaveTextContent(
      'Bridge Programme · Programme',
    )
  })

  it('leaves them out of an archived cycle', async () => {
    await setup({ programmes: true })
    await pick(/Cycle/, /Fall 2025/)
    await waitFor(() => expect(cards()).toHaveLength(3))
  })
})

describe('applicants: shared addresses', () => {
  it('narrows to a course', async () => {
    await setup({ programmes: true, link: { subjects: [`course:${COURSE.masr}`] } })
    const all = cards().map((el) => el.getAttribute('data-board-item')!)
    expect(all.length).toBeGreaterThan(0)
    for (const key of all) expect(key.endsWith(`:${COURSE.masr}`)).toBe(true)
    expect(screen.getByRole('button', { name: 'Clear' })).toBeVisible()
  })

  it('narrows to a programme', async () => {
    await setup({ programmes: true, link: { subjects: [`programme:${PROGRAMME.bridge}`] } })
    expect(cards()).toHaveLength(4)
  })

  it('opens an application of an archived cycle', async () => {
    await setup({ link: { application: 201 } })
    const opened = await dialog('Rana Sobhy')
    await waitFor(() => expect(opened).toBeVisible())
    expect(cards()).toHaveLength(3)
  })
})
