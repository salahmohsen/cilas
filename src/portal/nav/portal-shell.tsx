import { getTranslations } from 'next-intl/server'
import { Suspense } from 'react'

import { CilasLogo } from '@/components/cilas-logo'
import { NotificationToasts } from '@/components/notification-toasts'
import { Link } from '@/i18n/navigation'
import { LiveRegion } from '@/portal/feedback/announce'
import { PendingProvider } from '@/portal/pending/pending-provider'
import { UndoAllBar } from '@/portal/pending/undo-all-bar'

import { AccountMenu } from './account-menu'
import { BottomBar } from './bottom-bar'
import { FoldShell } from './fold-shell'
import { FoldProvider } from './fold-state'
import { NavCountsProvider } from './nav-counts'
import { NextSlot } from './next-slot'
import type { PortalNavItem } from './portal-nav'
import { Rail } from './rail'
import styles from './shell.module.css'
import { FoldBeforePaint } from './fold-before-paint'
import { Sidebar } from './sidebar'
import type { SpaceLink } from './space-links'

/** The shared signed-in shell. The rail has its own scrollport between its brand and controls. */
export async function PortalShell({
  nav,
  spaces,
  folded,
  accountId,
  nextSession,
  children,
}: {
  nav: PortalNavItem[]
  spaces: SpaceLink[]
  folded: boolean
  accountId: number
  nextSession: React.ReactNode
  children: React.ReactNode
}): Promise<React.JSX.Element> {
  const [t, header] = await Promise.all([getTranslations('Portal'), getTranslations('Header')])
  const wordmark = header('brand')
  return (
    <FoldProvider folded={folded} accountId={accountId}>
      <NavCountsProvider key={accountId}>
        <PendingProvider>
          <a href="#main" className={styles.skip}>
            {t('shell.skip')}
          </a>
          <LiveRegion />
          <NotificationToasts />
          <FoldShell>
            <Rail
              brand={
                <Link href="/" className={styles.brand} aria-label={wordmark}>
                  <CilasLogo className={styles.logo} height={32} width={19} />
                </Link>
              }
            >
              <Sidebar items={nav} spaces={spaces} />
              <footer className={styles.footer}>
                <NextSlot>
                  <Suspense fallback={null}>{nextSession}</Suspense>
                </NextSlot>
                <div className={styles.tools}>
                  <div className={styles.account}>
                    <Suspense fallback={null}>
                      <AccountMenu />
                    </Suspense>
                  </div>
                </div>
              </footer>
            </Rail>
            <FoldBeforePaint />
            <main className={styles.main}>
              <div id="main" tabIndex={-1} className={`${styles.content} mx-auto w-full max-w-300`}>
                {children}
              </div>
            </main>
            <UndoAllBar />
            <BottomBar items={nav} spaces={spaces} />
          </FoldShell>
        </PendingProvider>
      </NavCountsProvider>
    </FoldProvider>
  )
}
