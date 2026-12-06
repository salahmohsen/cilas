import { act, cleanup, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse, sse } from 'msw'
import { afterEach, expect, it } from 'vitest'

import { ToastStack, ToastStackProvider } from '@/components/arc/toast-stack/toast-stack'
import type { ClientNotificationEvent } from '@/lib/realtime/events'

import { messagesOf, renderWithIntl } from '../../testing/intl.test-utils'
import { mockNetwork } from '../../testing/msw-browser.test-utils'
import { NotificationToasts } from './notification-toasts'

const open: { send: (data: string) => void }[] = []

mockNetwork(
  sse<{ notification: string }>('/api/notifications/stream', ({ client }) => {
    open.push({ send: (data) => client.send({ event: 'notification', data }) })
  }),
  http.get('/api/notifications', () => HttpResponse.json({ docs: [] })),
)

afterEach(() => {
  cleanup()
  open.length = 0
})

const event = (op: ClientNotificationEvent['op'], id: number, description: string) =>
  ({
    op,
    id,
    doc: {
      id,
      kind: 'approved',
      title: 'Approved',
      description,
      link: '/admin/collections/articles/5',
      createdAt: '2036-01-01T00:00:00.000Z',
    },
  }) satisfies ClientNotificationEvent

it('toasts a new notification with its Open action, and nothing for a read mark', async () => {
  const t = messagesOf.en.Notifications
  renderWithIntl(
    <ToastStackProvider>
      <NotificationToasts />
      <ToastStack label={t.label} />
    </ToastStackProvider>,
  )
  await waitFor(() => expect(open).toHaveLength(1))

  await act(() => open[0]!.send(JSON.stringify(event('updated', 1, 'An old row was read'))))
  await act(() => open[0]!.send(JSON.stringify(event('created', 2, 'Your article is published'))))

  await waitFor(async () =>
    expect(await screen.findByText('Your article is published')).toBeVisible(),
  )
  expect(screen.queryByText('An old row was read')).toBeNull()
  expect(screen.getByRole('button', { name: t.open })).toBeVisible()
})
