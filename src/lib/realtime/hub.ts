import pg from 'pg'

import { env } from '@/env'

import { backoff } from './backoff'
import {
  NOTIFICATION_CHANNEL,
  type ClientNotificationEvent,
  type ClientThreadEvent,
  type NotificationEvent,
  type ThreadWire,
} from './events'

export type Sink = {
  event: (event: ClientNotificationEvent) => void
  /** A thread event this account may read. */
  thread: (event: ClientThreadEvent) => void
  /** Events may have been missed (the listener reconnected): refetch. */
  resync: () => void
}

type Hub = {
  sinks: Map<number, Set<Sink>>
  client: pg.Client | null
  connecting: Promise<void> | null
  retry: ReturnType<typeof setTimeout> | null
  delay: number
}

// One hub per process; the global keeps it across dev reloads of this module.
const scope = globalThis as typeof globalThis & { __cilasNotificationHub?: Hub }
const hub: Hub = (scope.__cilasNotificationHub ??= {
  sinks: new Map(),
  client: null,
  connecting: null,
  retry: null,
  delay: 1_000,
})

const log = (msg: string, err?: unknown) =>
  err ? console.error(`[notifications] ${msg}`, err) : console.info(`[notifications] ${msg}`)

/**
 * A thread event goes to the tabs of its recipients only, each told whether
 * its own account caused it. No account id leaves the server.
 */
const deliverThread = ({ stream: _, recipients, actor, ...rest }: ThreadWire) => {
  for (const recipient of new Set(recipients)) {
    const sinks = hub.sinks.get(recipient)
    if (!sinks) continue
    const event: ClientThreadEvent = { ...rest, self: actor === recipient }
    for (const sink of sinks) sink.thread(event)
  }
}

const deliver = (raw: string | undefined) => {
  if (!raw) return
  let event: NotificationEvent | ThreadWire
  try {
    event = JSON.parse(raw) as NotificationEvent | ThreadWire
  } catch {
    return
  }
  if ('stream' in event) {
    if (event.stream === 'thread' && Array.isArray(event.recipients)) deliverThread(event)
    return
  }
  const sinks = hub.sinks.get(event.recipient)
  if (!sinks) return
  const { recipient: _, ...forClient } = event
  for (const sink of sinks) sink.event(forClient)
}

const resyncAll = () => {
  for (const sinks of hub.sinks.values()) for (const sink of sinks) sink.resync()
}

const scheduleReconnect = () => {
  if (hub.retry) return
  const wait = hub.delay
  hub.delay = backoff(hub.delay, 30_000)
  hub.retry = setTimeout(() => {
    hub.retry = null
    void connect()
  }, wait)
}

/**
 * The instance's one LISTEN connection, outside Payload's pool so a held
 * connection never starves queries. After a drop it reconnects with backoff
 * and tells every open tab to refetch what it may have missed.
 */
const connect = (): Promise<void> => {
  if (hub.client || hub.connecting) return hub.connecting ?? Promise.resolve()
  const client = new pg.Client({
    connectionString: env.DATABASE_LISTEN_URL ?? env.DATABASE_URL,
    keepAlive: true,
    application_name: 'cilas-notifications',
  })
  const drop = (err?: unknown) => {
    if (hub.client !== client) return
    log('listener lost, reconnecting', err)
    hub.client = null
    client.end().catch(() => {})
    scheduleReconnect()
  }
  // Attached before connecting: pg emits `error` on a dead socket, and with no
  // listener that throws and stops the process. While connecting, `drop` does
  // nothing: the failed connect or LISTEN query below schedules the retry.
  client.on('notification', (msg) => deliver(msg.payload))
  client.on('error', drop)
  client.on('end', () => drop())
  hub.connecting = client
    .connect()
    .then(() => client.query(`LISTEN ${NOTIFICATION_CHANNEL}`))
    .then(() => {
      const recovered = hub.delay > 1_000
      hub.client = client
      hub.delay = 1_000
      log('listening')
      if (recovered) resyncAll()
    })
    .catch((err) => {
      client.end().catch(() => {})
      log('listener failed to connect', err)
      scheduleReconnect()
    })
    .finally(() => {
      hub.connecting = null
    })
  return hub.connecting
}

/** Adds a tab's stream for an account; returns its removal. */
export const subscribe = (recipient: number, sink: Sink): (() => void) => {
  let set = hub.sinks.get(recipient)
  if (!set) hub.sinks.set(recipient, (set = new Set()))
  set.add(sink)
  void connect()
  return () => {
    set.delete(sink)
    if (!set.size) hub.sinks.delete(recipient)
  }
}
