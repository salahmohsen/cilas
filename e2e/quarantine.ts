/**
 * E2E tests that CI skips, as Playwright `grepInvert` patterns over
 * "file › describe › title". Remove an entry with its fix. Add nothing here
 * without a tracked fix.
 *
 * Tracked: queue PR 1b (flaky and base-failing tests).
 */
export const QUARANTINE: RegExp[] = [
  /public-calendar-edit\.e2e\.test\.ts .*an admin saves two courses and gets one dialog for both spaces/,
  /portal-shell\.e2e\.test\.ts .*fold trigger \(1440\) the shortcut turns off \((en|ar)\)/,
]
