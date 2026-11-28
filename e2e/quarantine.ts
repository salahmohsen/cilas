const QUEUE_1B = 'ledger PR QUEUE 1b, flaky/base-failing tests'

const ENTRIES = [
  {
    title:
      /public-calendar-edit\.e2e\.test\.ts .*an admin saves two courses and gets one dialog for both spaces/,
    tracked: QUEUE_1B,
  },
  {
    title: /portal-shell\.e2e\.test\.ts .*fold trigger \(1440\) the shortcut turns off \((en|ar)\)/,
    tracked: QUEUE_1B,
  },
]

/**
 * E2E tests that CI skips, as Playwright `grepInvert` patterns over
 * "file › describe › title". Remove an entry with its fix. Add nothing here
 * without a tracked fix.
 */
export const QUARANTINE = ENTRIES.map((entry) => entry.title)
