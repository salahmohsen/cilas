const readers = new Set<() => void>()

/**
 * The reader's own work changed: a decision of theirs reached the server. The
 * server sends the reader no notification of their own move, so the page that
 * made it says so. Every subscriber reads again, as it does for a work event.
 */
export const workChanged = (): void => {
  for (const read of [...readers]) read()
}

export const subscribeOwnWork = (read: () => void): (() => void) => {
  readers.add(read)
  return () => {
    readers.delete(read)
  }
}
